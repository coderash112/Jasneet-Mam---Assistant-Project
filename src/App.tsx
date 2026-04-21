import { useState, useCallback } from "react";
import { 
  Upload, 
  FileSpreadsheet, 
  AlertCircle, 
  CheckCircle2, 
  Send, 
  RefreshCw,
  Search,
  Mail,
  FileText,
  LayoutDashboard,
  X,
  Eye
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Toaster, toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { parseExcel, reconcileData, ReconciliationResult, ExcelData } from "@/lib/excel";

export default function App() {
  const [internalFile, setInternalFile] = useState<File | null>(null);
  const [externalFile, setExternalFile] = useState<File | null>(null);
  const [mappingFile, setMappingFile] = useState<File | null>(null);
  
  const [results, setResults] = useState<ReconciliationResult[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [smtpStatus, setSmtpStatus] = useState<{ configured: boolean, host: string } | null>(null);

  const checkSmtpStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/smtp-status");
      const data = await res.json();
      setSmtpStatus(data);
    } catch (e) {
      console.error("Failed to check SMTP status", e);
    }
  }, []);

  useState(() => {
    checkSmtpStatus();
  });

  const handleProcess = async () => {
    if (!internalFile || !externalFile || !mappingFile) {
      toast.error("Please upload all three required files.");
      return;
    }

    setIsProcessing(true);
    try {
      const internalData = await parseExcel(internalFile);
      const externalData = await parseExcel(externalFile);
      const mappingData = await parseExcel(mappingFile);

      const reconciliationResults = reconcileData(internalData, externalData, mappingData);
      setResults(reconciliationResults);
      toast.success(`Processed ${reconciliationResults.length} records successfully.`);
    } catch (error) {
      console.error(error);
      toast.error("Failed to process Excel files. Please check the formats.");
    } finally {
      setIsProcessing(false);
    }
  };

  const sendAlerts = async () => {
    const alertsToSend = results.filter(r => Math.abs(r.discrepancyHours) > 0.01 && r.email);
    
    if (alertsToSend.length === 0) {
      toast.info("No discrepancies in hours found to alert.");
      return;
    }

    toast.promise(
      fetch("/api/send-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cc: "jasneet81@gmail.com",
          alerts: alertsToSend.map(a => ({
            name: a.employeeName,
            email: a.email,
            internalHours: a.internalHours,
            externalHours: a.externalHours,
            difference: a.discrepancyHours
          }))
        })
      }).then(res => res.json()),
      {
        loading: "Sending alerts...",
        success: (data) => {
          if (data.logged) {
            return "Demo mode: Alerts logged to server console.";
          }
          return `Successfully sent ${alertsToSend.length} alerts with CC to jasneet81@gmail.com.`;
        },
        error: "Failed to send alerts."
      }
    );
  };

  const handleReasonChange = (index: number, reason: string) => {
    const newResults = [...results];
    // Find the actual index in the results array if filtered
    const actualIndex = results.findIndex(r => r.employeeName === filteredResults[index].employeeName);
    if (actualIndex !== -1) {
      newResults[actualIndex].reason = reason;
      setResults(newResults);
    }
  };

  const filteredResults = results.filter(r => 
    r.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const discrepancies = results.filter(r => r.hasDiscrepancy);
  const hourDiscrepancies = results.filter(r => Math.abs(r.discrepancyHours) > 0.01);
  const costDiscrepancies = results.filter(r => Math.abs(r.discrepancyAmount) > 0.01);

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-bg-gray font-sans text-text-dark">
      <Toaster position="top-right" />
      
      {/* Header */}
      <header className="h-16 bg-white border-b border-border-color flex items-center justify-between px-6 flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-primary-blue rounded flex items-center justify-center text-white font-bold">
            JK
          </div>
          <h1 className="text-xl font-medium text-header-blue">JK Assistant</h1>
        </div>
        <div className="text-text-muted text-sm">
          Billing Reconciliation Module v2.1
        </div>
      </header>

      <main className="flex-grow grid grid-cols-[280px_1fr] overflow-hidden">
        {/* Sidebar */}
        <aside className="bg-white border-r border-border-color p-6 flex flex-col gap-6 overflow-y-auto">
          <div className="text-xs font-bold uppercase tracking-widest text-text-muted">
            Configuration Sheets
          </div>
          
          <div className="flex flex-col gap-4">
            <FileCard 
              label="Internal billing" 
              file={internalFile}
              setFile={setInternalFile}
            />
            <FileCard 
              label="External Billing" 
              file={externalFile}
              setFile={setExternalFile}
            />
            <FileCard 
              label="Mapping Definitions" 
              file={mappingFile}
              setFile={setMappingFile}
            />
          </div>

          <Card className="border-none shadow-none bg-slate-50/50">
            <CardHeader className="p-3 pb-0">
              <CardTitle className="text-[10px] font-bold text-text-muted uppercase tracking-wider">Connection Status</CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] text-text-dark">Email Service</span>
                {smtpStatus?.configured ? (
                  <Badge variant="outline" className="bg-success/10 text-success border-success/20 text-[9px] h-4">Active</Badge>
                ) : (
                  <Badge variant="outline" className="bg-amber-100 text-amber-700 border-amber-200 text-[9px] h-4">Demo</Badge>
                )}
              </div>
              {smtpStatus?.configured ? (
                <div className="text-[9px] text-text-muted truncate">
                  Host: {smtpStatus.host}
                </div>
              ) : (
                <p className="text-[9px] text-text-muted leading-tight">
                  Configure SMTP secrets to send actual emails.
                </p>
              )}
            </CardContent>
          </Card>

          <Button 
            className="mt-auto h-12 bg-header-blue hover:bg-header-blue/90 text-white font-semibold rounded-md"
            disabled={isProcessing}
            onClick={handleProcess}
          >
            {isProcessing ? (
              <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4 mr-2" />
            )}
            {results.length > 0 ? "RE-RUN COMPARISON" : "RUN COMPARISON"}
          </Button>
        </aside>

        {/* Content Area */}
        <div className="p-6 flex flex-col gap-5 overflow-hidden">
          {results.length > 0 ? (
            <>
              <div className="grid grid-cols-3 gap-4">
                <StatCard label="Total Employees Scanned" value={results.length} />
                <StatCard label="Hours Discrepancies" value={hourDiscrepancies.length} isDanger />
                <StatCard label="Cost Mismatches" value={costDiscrepancies.length} isDanger />
              </div>

              <div className="bg-white border border-border-color rounded-lg flex-grow flex flex-col overflow-hidden">
                <div className="p-4 border-b border-border-color flex items-center justify-between bg-white sticky top-0 z-10">
                  <h2 className="font-semibold text-header-blue">Reconciliation Report</h2>
                  <div className="relative w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                    <Input 
                      placeholder="Search employees..." 
                      className="pl-9 h-9 bg-bg-gray border-border-color text-sm"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                </div>
                
                <div className="flex-grow overflow-auto">
                  <Table>
                    <TableHeader className="bg-header-blue sticky top-0 z-10">
                      <TableRow className="hover:bg-transparent border-none">
                        <TableHead className="text-white font-medium h-11">Employee Name</TableHead>
                        <TableHead className="text-white font-medium h-11 text-right">Internal Hrs</TableHead>
                        <TableHead className="text-white font-medium h-11 text-right">External Hrs</TableHead>
                        <TableHead className="text-white font-medium h-11 text-right">Delta (Hrs)</TableHead>
                        <TableHead className="text-white font-medium h-11 text-right">Internal Rate</TableHead>
                        <TableHead className="text-white font-medium h-11 text-right">External Rate</TableHead>
                        <TableHead className="text-white font-medium h-11 text-right">Internal Amt</TableHead>
                        <TableHead className="text-white font-medium h-11 text-right">External Amt</TableHead>
                        <TableHead className="text-white font-medium h-11 text-right">Delta (Amt)</TableHead>
                        <TableHead className="text-white font-medium h-11">Reason</TableHead>
                        <TableHead className="text-white font-medium h-11 text-right">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredResults.map((row, i) => (
                        <TableRow key={i} className="geometric-table-row border-b border-[#F1F3F4] last:border-0">
                          <TableCell className="py-3">
                            <div className="flex flex-col">
                              <span className="font-semibold text-text-dark">{row.employeeName}</span>
                              <span className="text-[11px] text-text-muted">{row.email || "No email mapped"}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right py-3">{row.internalHours.toFixed(1)}</TableCell>
                          <TableCell className="text-right py-3">{row.externalHours.toFixed(1)}</TableCell>
                          <TableCell className={`text-right py-3 font-bold ${row.discrepancyHours !== 0 ? "text-danger" : "text-text-muted"}`}>
                            {row.discrepancyHours.toFixed(1)}
                          </TableCell>
                          <TableCell className="text-right py-3">${row.internalRate.toFixed(2)}</TableCell>
                          <TableCell className={`text-right py-3 ${Math.abs(row.internalRate - row.externalRate) > 0.01 ? "text-danger font-bold" : ""}`}>
                            ${row.externalRate.toFixed(2)}
                          </TableCell>
                          <TableCell className="text-right py-3">${row.internalAmount.toLocaleString()}</TableCell>
                          <TableCell className="text-right py-3">${row.externalAmount.toLocaleString()}</TableCell>
                          <TableCell className={`text-right py-3 font-bold ${row.discrepancyAmount !== 0 ? "text-danger" : "text-text-muted"}`}>
                            ${row.discrepancyAmount.toLocaleString()}
                          </TableCell>
                          <TableCell className="py-2">
                            <Input 
                              placeholder="Enter reason..." 
                              className="h-8 text-[11px] w-32"
                              value={row.reason || ""}
                              onChange={(e) => handleReasonChange(i, e.target.value)}
                            />
                          </TableCell>
                          <TableCell className="text-right py-3">
                            {row.hasDiscrepancy ? (
                              <span className="text-[11px] font-medium text-danger bg-danger/10 px-2 py-1 rounded">
                                Alert Required
                              </span>
                            ) : (
                              <span className="text-[11px] text-[#AAA]">Resolved</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="flex items-center justify-between w-full">
                <div className="flex gap-2">
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="outline" className="border-header-blue text-header-blue hover:bg-header-blue/5">
                        <Eye className="w-4 h-4 mr-2" />
                        Admin Summary
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>Admin Discrepancy Summary</DialogTitle>
                        <DialogDescription>
                          Tabulated view of both Hour and Cost/Rate discrepancies.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="mt-4">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Employee</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead className="text-right">Int Hrs</TableHead>
                              <TableHead className="text-right">Ext Hrs</TableHead>
                              <TableHead className="text-right">Int Rate</TableHead>
                              <TableHead className="text-right">Ext Rate</TableHead>
                              <TableHead>Reason</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {discrepancies.map((d, idx) => (
                              <TableRow key={idx}>
                                <TableCell className="font-medium">{d.employeeName}</TableCell>
                                <TableCell>
                                  <div className="flex gap-1">
                                    {Math.abs(d.discrepancyHours) > 0.01 && <Badge variant="outline" className="text-[10px]">Hr</Badge>}
                                    {(Math.abs(d.internalRate - d.externalRate) > 0.01 || Math.abs(d.discrepancyAmount) > 0.01) && <Badge variant="outline" className="text-[10px]">Cost</Badge>}
                                  </div>
                                </TableCell>
                                <TableCell className="text-right">{d.internalHours.toFixed(1)}</TableCell>
                                <TableCell className="text-right">{d.externalHours.toFixed(1)}</TableCell>
                                <TableCell className="text-right">${d.internalRate.toFixed(2)}</TableCell>
                                <TableCell className="text-right">${d.externalRate.toFixed(2)}</TableCell>
                                <TableCell className="text-xs italic text-text-muted">{d.reason || "N/A"}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </DialogContent>
                  </Dialog>

                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="outline" className="border-amber-600 text-amber-600 hover:bg-amber-50">
                        <Eye className="w-4 h-4 mr-2" />
                        Member Summary
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>Member Hour Discrepancies</DialogTitle>
                        <DialogDescription>
                          Summary of discrepancies related only to hours.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="mt-4">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Employee</TableHead>
                              <TableHead className="text-right">Int Hrs</TableHead>
                              <TableHead className="text-right">Ext Hrs</TableHead>
                              <TableHead className="text-right">Delta</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {hourDiscrepancies.map((d, idx) => (
                              <TableRow key={idx}>
                                <TableCell className="font-medium">{d.employeeName}</TableCell>
                                <TableCell className="text-right">{d.internalHours.toFixed(1)}</TableCell>
                                <TableCell className="text-right">{d.externalHours.toFixed(1)}</TableCell>
                                <TableCell className="text-right font-bold text-danger">{d.discrepancyHours.toFixed(1)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>

                <Button 
                  onClick={sendAlerts}
                  className="bg-primary-blue hover:bg-primary-blue/90 text-white font-bold py-3 px-6 rounded text-sm"
                >
                  <Send className="w-4 h-4 mr-2" />
                  SEND EMAIL TO DEFAULTERS
                </Button>
              </div>
            </>
          ) : (
            <div className="flex-grow flex items-center justify-center">
              <div className="max-w-md text-center space-y-4">
                <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto">
                  <FileSpreadsheet className="w-8 h-8 text-text-muted" />
                </div>
                <h2 className="text-xl font-semibold text-header-blue">Ready to Reconcile</h2>
                <p className="text-text-muted text-sm">
                  Upload your internal attendance, external billing, and mapping sheets in the sidebar to begin the comparison.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function FileCard({ label, file, setFile }: { 
  label: string, 
  file: File | null, 
  setFile: (f: File | null) => void 
}) {
  return (
    <div className="border border-dashed border-border-color p-4 rounded-lg flex flex-col gap-2 bg-[#FAFAFA] relative group">
      <span className="text-[12px] text-text-muted">{label}</span>
      {file ? (
        <>
          <div className="text-[13px] font-semibold text-primary-blue flex items-center gap-2">
            <FileText className="w-4 h-4" />
            <span className="truncate">{file.name}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-success flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Sheet verified
            </span>
            <button 
              onClick={() => setFile(null)}
              className="text-[11px] text-danger hover:underline"
            >
              Remove
            </button>
          </div>
        </>
      ) : (
        <div className="relative h-10">
          <Input 
            type="file" 
            accept=".xlsx, .xls, .csv" 
            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          <div className="absolute inset-0 border border-border-color rounded flex items-center justify-center text-[12px] text-text-muted group-hover:bg-slate-50 transition-colors">
            Choose File
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, isDanger = false }: { label: string, value: string | number, isDanger?: boolean }) {
  return (
    <div className="bg-white p-5 rounded-lg border border-border-color">
      <div className="text-[12px] text-text-muted">{label}</div>
      <div className={`text-2xl font-bold mt-1 ${isDanger && value !== 0 ? "text-danger" : "text-text-dark"}`}>
        {value}
      </div>
    </div>
  );
}
