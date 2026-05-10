import { useState } from "react";
import { Plus, Pencil, Trash2, Search } from "lucide-react";
import {
  useListEmployees,
  useCreateEmployee,
  useUpdateEmployee,
  useDeleteEmployee,
  useListOffices,
  getListEmployeesQueryKey,
} from "@workspace/api-client-react";
import type { Employee } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";

const EMPLOYEE_STATUSES = [
  { value: "active", label: "Active", color: "bg-emerald-100 text-emerald-700" },
  { value: "inactive", label: "Inactive", color: "bg-gray-100 text-gray-600" },
  { value: "on_leave", label: "On Leave", color: "bg-amber-100 text-amber-700" },
];

function statusMeta(status: string) {
  return EMPLOYEE_STATUSES.find((s) => s.value === status) ?? { label: status, color: "bg-gray-100 text-gray-600" };
}

function formatDate(d: string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function tenureLabel(hireDate: string, terminationDate: string | null | undefined) {
  const start = new Date(hireDate);
  const end = terminationDate ? new Date(terminationDate) : new Date();
  const days = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  const yrs = (days / 365).toFixed(1);
  return `${yrs}y`;
}

type FormValues = {
  name: string; email: string; role: string; department: string;
  officeId: string; hireDate: string; status: string;
  promotionCount: string; lastPromotionDate: string; terminationDate: string; notes: string;
};

function EmployeeForm({ employee, offices, onClose }: {
  employee?: Employee; offices: { id: number; name: string }[]; onClose: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateEmployee();
  const update = useUpdateEmployee();

  const toDateInput = (d: string | null | undefined) =>
    d ? new Date(d).toISOString().slice(0, 10) : "";

  const form = useForm<FormValues>({
    defaultValues: {
      name: employee?.name ?? "",
      email: employee?.email ?? "",
      role: employee?.role ?? "",
      department: employee?.department ?? "",
      officeId: employee?.officeId ? String(employee.officeId) : "",
      hireDate: toDateInput(employee?.hireDate),
      status: employee?.status ?? "active",
      promotionCount: String(employee?.promotionCount ?? 0),
      lastPromotionDate: toDateInput(employee?.lastPromotionDate),
      terminationDate: toDateInput(employee?.terminationDate),
      notes: employee?.notes ?? "",
    },
  });

  function buildPayload(v: FormValues) {
    return {
      name: v.name,
      email: v.email || undefined,
      role: v.role || undefined,
      department: v.department || undefined,
      officeId: v.officeId ? Number(v.officeId) : undefined,
      hireDate: v.hireDate,
      status: v.status,
      promotionCount: Number(v.promotionCount) || 0,
      lastPromotionDate: v.lastPromotionDate || undefined,
      terminationDate: v.terminationDate || undefined,
      notes: v.notes || undefined,
    };
  }

  function onSubmit(v: FormValues) {
    const payload = buildPayload(v);
    if (employee) {
      update.mutate({ id: employee.id, data: payload }, {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getListEmployeesQueryKey() });
          qc.invalidateQueries({ queryKey: ["/api/analytics"] });
          toast({ title: "Employee updated" });
          onClose();
        },
        onError: () => toast({ title: "Failed to update", variant: "destructive" }),
      });
    } else {
      create.mutate({ data: payload as Parameters<typeof create.mutate>[0]["data"] }, {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getListEmployeesQueryKey() });
          qc.invalidateQueries({ queryKey: ["/api/analytics"] });
          toast({ title: "Employee added" });
          onClose();
        },
        onError: () => toast({ title: "Failed to create", variant: "destructive" }),
      });
    }
  }

  const isPending = create.isPending || update.isPending;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <FormField control={form.control} name="name" rules={{ required: "Name required" }} render={({ field }) => (
            <FormItem className="col-span-2">
              <FormLabel>Name *</FormLabel>
              <FormControl><Input data-testid="input-name" placeholder="Full name" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="email" render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl><Input data-testid="input-email" placeholder="email@company.com" {...field} /></FormControl>
            </FormItem>
          )} />
          <FormField control={form.control} name="role" render={({ field }) => (
            <FormItem>
              <FormLabel>Role</FormLabel>
              <FormControl><Input data-testid="input-role" placeholder="Job title" {...field} /></FormControl>
            </FormItem>
          )} />
          <FormField control={form.control} name="department" render={({ field }) => (
            <FormItem>
              <FormLabel>Department</FormLabel>
              <FormControl><Input data-testid="input-department" placeholder="e.g. Engineering" {...field} /></FormControl>
            </FormItem>
          )} />
          <FormField control={form.control} name="officeId" render={({ field }) => (
            <FormItem>
              <FormLabel>Office</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger data-testid="select-office"><SelectValue placeholder="Select office" /></SelectTrigger>
                </FormControl>
                <SelectContent>
                  {offices.map((o) => <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </FormItem>
          )} />
          <FormField control={form.control} name="hireDate" rules={{ required: "Hire date required" }} render={({ field }) => (
            <FormItem>
              <FormLabel>Hire Date *</FormLabel>
              <FormControl><Input data-testid="input-hire-date" type="date" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="status" render={({ field }) => (
            <FormItem>
              <FormLabel>Status</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger data-testid="select-status"><SelectValue /></SelectTrigger>
                </FormControl>
                <SelectContent>
                  {EMPLOYEE_STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </FormItem>
          )} />
          <FormField control={form.control} name="promotionCount" render={({ field }) => (
            <FormItem>
              <FormLabel>Promotions</FormLabel>
              <FormControl><Input data-testid="input-promotions" type="number" min="0" {...field} /></FormControl>
            </FormItem>
          )} />
          <FormField control={form.control} name="lastPromotionDate" render={({ field }) => (
            <FormItem>
              <FormLabel>Last Promotion</FormLabel>
              <FormControl><Input data-testid="input-last-promotion" type="date" {...field} /></FormControl>
            </FormItem>
          )} />
          <FormField control={form.control} name="terminationDate" render={({ field }) => (
            <FormItem>
              <FormLabel>Termination Date</FormLabel>
              <FormControl><Input data-testid="input-termination" type="date" {...field} /></FormControl>
            </FormItem>
          )} />
          <FormField control={form.control} name="notes" render={({ field }) => (
            <FormItem className="col-span-2">
              <FormLabel>Notes</FormLabel>
              <FormControl><Input data-testid="input-notes" placeholder="Optional notes" {...field} /></FormControl>
            </FormItem>
          )} />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={isPending} data-testid="button-submit">
            {isPending ? "Saving..." : employee ? "Update" : "Add Employee"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export default function Employees() {
  const [search, setSearch] = useState("");
  const [officeId, setOfficeId] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | undefined>();
  const qc = useQueryClient();
  const { toast } = useToast();

  const officeParam = officeId === "all" ? undefined : Number(officeId);
  const statusParam = statusFilter === "all" ? undefined : statusFilter;

  const { data: employees, isLoading } = useListEmployees({ officeId: officeParam, status: statusParam });
  const { data: offices } = useListOffices();
  const deleteEmployee = useDeleteEmployee();

  const filtered = (employees ?? []).filter((e) =>
    !search || e.name.toLowerCase().includes(search.toLowerCase()) ||
    (e.role?.toLowerCase().includes(search.toLowerCase()))
  );

  function handleDelete(id: number) {
    if (!confirm("Delete this employee?")) return;
    deleteEmployee.mutate({ id }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListEmployeesQueryKey() });
        qc.invalidateQueries({ queryKey: ["/api/analytics"] });
        toast({ title: "Employee deleted" });
      },
    });
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Employees</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Track headcount, tenure, and internal growth</p>
        </div>
        <Button onClick={() => { setEditing(undefined); setDialogOpen(true); }} data-testid="button-add-employee" className="gap-2">
          <Plus className="w-4 h-4" /> Add Employee
        </Button>
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input data-testid="input-search" className="pl-9" placeholder="Search name or role..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger data-testid="filter-status" className="w-40 bg-card"><SelectValue placeholder="All statuses" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {EMPLOYEE_STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={officeId} onValueChange={setOfficeId}>
          <SelectTrigger data-testid="filter-office" className="w-44 bg-card"><SelectValue placeholder="All offices" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All offices</SelectItem>
            {offices?.map((o) => <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/50">
            <tr>
              {["Employee", "Role", "Office", "Hire Date", "Tenure", "Status", "Promotions", ""].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">Loading...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">No employees found</td></tr>
            ) : filtered.map((e) => {
              const sm = statusMeta(e.status);
              return (
                <tr key={e.id} data-testid={`row-employee-${e.id}`} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{e.name}</p>
                    {e.email && <p className="text-xs text-muted-foreground">{e.email}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <p>{e.role ?? "—"}</p>
                    {e.department && <p className="text-xs text-muted-foreground">{e.department}</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{e.officeName ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(e.hireDate)}</td>
                  <td className="px-4 py-3 font-medium">{tenureLabel(e.hireDate, e.terminationDate)}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${sm.color}`}>
                      {sm.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {(e.promotionCount ?? 0) > 0 ? (
                      <span className="inline-flex items-center gap-1 text-violet-700 font-medium">
                        {e.promotionCount}x
                      </span>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditing(e); setDialogOpen(true); }} data-testid={`button-edit-${e.id}`}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDelete(e.id)} data-testid={`button-delete-${e.id}`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="px-4 py-2 border-t border-border text-xs text-muted-foreground">
          {filtered.length} employee{filtered.length !== 1 ? "s" : ""}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Employee" : "Add Employee"}</DialogTitle>
          </DialogHeader>
          <EmployeeForm employee={editing} offices={offices ?? []} onClose={() => setDialogOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
