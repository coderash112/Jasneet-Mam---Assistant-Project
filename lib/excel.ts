import * as XLSX from 'xlsx';

export interface ExcelData {
  [key: string]: any;
}

export interface ReconciliationResult {
  employeeName: string;
  email: string;
  internalHours: number;
  externalHours: number;
  internalCost: number;
  externalCost: number;
  internalAmount: number;
  externalAmount: number;
  internalRate: number;
  externalRate: number;
  discrepancyHours: number;
  discrepancyCost: number;
  discrepancyAmount: number;
  hasDiscrepancy: boolean;
  reason?: string;
}

export interface WorkbookData {
  [sheetName: string]: ExcelData[];
}

export const parseExcel = async (file: File): Promise<WorkbookData> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const result: WorkbookData = {};
        workbook.SheetNames.forEach(name => {
          const worksheet = workbook.Sheets[name];
          result[name] = XLSX.utils.sheet_to_json(worksheet);
        });
        resolve(result);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
};

export const reconcileData = (
  internalWorkbook: WorkbookData,
  externalWorkbook: WorkbookData,
  mappingWorkbook: WorkbookData
): ReconciliationResult[] => {
  // Get the first sheet of each for data
  const internal = Object.values(internalWorkbook)[0] || [];
  const external = Object.values(externalWorkbook)[0] || [];
  
  // Mapping sheet: first sheet is mapping, look for "Email ids" tab for emails
  const mapping = Object.values(mappingWorkbook)[0] || [];
  const emailTab = mappingWorkbook["Email ids"] || mappingWorkbook["Email IDs"] || mappingWorkbook["Email ID"] || mappingWorkbook["email id"] || [];

  // Find column names from mapping
  const getMap = (field: string) => mapping.find(m => 
    Object.values(m).some(val => String(val).toLowerCase().includes(field.toLowerCase()))
  );
  
  // Fallback to common names if mapping is unclear
  const nameMap = getMap('name');
  const hoursMap = getMap('hours');
  const costMap = getMap('cost');
  const amountMap = getMap('amount');

  const results: ReconciliationResult[] = [];

  // Create lookup for emails from the "Email ID" tab
  const emailLookup = new Map<string, string>();
  emailTab.forEach(row => {
    const name = row["Name"] || row["Employee Name"] || Object.values(row)[0];
    const email = row["Email"] || row["Email ID"] || Object.values(row)[1];
    if (name && email) emailLookup.set(String(name).trim().toLowerCase(), String(email).trim());
  });

  // Create a map for external data for quick lookup
  const externalLookup = new Map<string, ExcelData>();
  external.forEach(row => {
    const name = row["Name"] || row["Employee Name"] || Object.values(row)[0];
    if (name) externalLookup.set(String(name).trim().toLowerCase(), row);
  });

  internal.forEach(intRow => {
    const name = String(intRow["Name"] || intRow["Employee Name"] || Object.values(intRow)[0] || '').trim();
    if (!name || name.toLowerCase().includes("sum") || name.toLowerCase().includes("total")) return;

    const extRow = externalLookup.get(name.toLowerCase());
    
    // Try to get values using mapping or common keys
    const getVal = (row: ExcelData, map: ExcelData | undefined, fallbackKeys: string[]) => {
      if (map) {
        const key = row === intRow ? map.Internal : map.External;
        if (key && row[key] !== undefined) return Number(row[key]) || 0;
      }
      
      // Get all keys from the row for case-insensitive matching
      const rowKeys = Object.keys(row);
      
      for (const fallbackKey of fallbackKeys) {
        const matchingKey = rowKeys.find(k => k.trim().toLowerCase() === fallbackKey.toLowerCase());
        if (matchingKey !== undefined && row[matchingKey] !== undefined) {
          return Number(row[matchingKey]) || 0;
        }
      }
      return 0;
    };

    const extHeaders = external.length > 0 ? Object.keys(external[0]) : [];
    const intHeaders = internal.length > 0 ? Object.keys(internal[0]) : [];
    
    const intHours = getVal(intRow, hoursMap, ["No. of hours", "Hours", "Billable Hours", "Internal Hours"]);
    
    // External hours: Col H (index 7) as requested
    let extHours = 0;
    if (extRow) {
      const hKey = extHeaders[7];
      extHours = hKey ? Number(extRow[hKey]) || 0 : 0;
      
      // Fallback if index lookup fails or is 0
      if (extHours === 0) {
        extHours = getVal(extRow, hoursMap, ["Hours", "Billable Hours", "External Hours"]);
      }
    }
    
    // Rates: Col I (index 8) as requested
    const intRateKey = intHeaders[8];
    const extRateKey = extHeaders[8];
    const intRate = intRateKey ? Number(intRow[intRateKey]) || 0 : 0;
    const extRate = (extRow && extRateKey) ? Number(extRow[extRateKey]) || 0 : 0;

    const intCost = getVal(intRow, costMap, ["Cost", "Unit Cost", "Rate"]);
    const extCost = extRow ? getVal(extRow, costMap, ["Cost", "Unit Cost", "Rate"]) : 0;
    
    const intAmount = getVal(intRow, amountMap, ["Total", "Amount", "Total Amount", "Billing"]);
    
    // External amount: Col J (index 9) as requested
    let extAmount = 0;
    if (extRow) {
      const jKey = extHeaders[9];
      extAmount = jKey ? Number(extRow[jKey]) || 0 : 0;
      
      // Fallback if index lookup fails or is 0
      if (extAmount === 0) {
        extAmount = getVal(extRow, amountMap, ["Billable Amt", "Amount", "Total Amount", "Billing"]);
      }
    }

    const email = emailLookup.get(name.toLowerCase()) || "";

    const discHours = Number((intHours - extHours).toFixed(2));
    const discCost = Number((intCost - extCost).toFixed(2));
    const discAmount = Number((intAmount - extAmount).toFixed(2));
    const discRate = Number((intRate - extRate).toFixed(2));

    results.push({
      employeeName: name,
      email: email,
      internalHours: intHours,
      externalHours: extHours,
      internalCost: intCost,
      externalCost: extCost,
      internalAmount: intAmount,
      externalAmount: extAmount,
      internalRate: intRate,
      externalRate: extRate,
      discrepancyHours: discHours,
      discrepancyCost: discCost,
      discrepancyAmount: discAmount,
      hasDiscrepancy: Math.abs(discHours) > 0.01 || Math.abs(discCost) > 0.01 || Math.abs(discAmount) > 0.01 || Math.abs(discRate) > 0.01,
      reason: ""
    });
  });

  return results;
};
