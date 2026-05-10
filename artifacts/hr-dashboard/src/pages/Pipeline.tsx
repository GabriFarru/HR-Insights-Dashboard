import { useState } from "react";
import { Plus, Pencil, Trash2, Search, UserCheck, CheckCircle2, Clock, TrendingUp } from "lucide-react";
import {
  useListCandidates,
  useCreateCandidate,
  useUpdateCandidate,
  useDeleteCandidate,
  useListOffices,
  useGetPipelineStats,
  getListCandidatesQueryKey,
} from "@workspace/api-client-react";
import type { Candidate } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";

const STATUSES = [
  { value: "interviewed", label: "Interviewed", color: "bg-blue-100 text-blue-700" },
  { value: "approved", label: "Approved", color: "bg-green-100 text-green-700" },
  { value: "pending_manager", label: "Pending Manager", color: "bg-amber-100 text-amber-700" },
  { value: "hired", label: "Hired", color: "bg-emerald-100 text-emerald-700" },
  { value: "rejected", label: "Rejected", color: "bg-red-100 text-red-700" },
  { value: "withdrawn", label: "Withdrawn", color: "bg-gray-100 text-gray-600" },
];

function statusMeta(status: string) {
  return STATUSES.find((s) => s.value === status) ?? { label: status, color: "bg-gray-100 text-gray-600" };
}

function formatDate(d: string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

type FormValues = {
  name: string; email: string; role: string; department: string;
  officeId: string; status: string;
  appliedAt: string; interviewedAt: string; contactedAt: string;
  managerRespondedAt: string; hiredAt: string; notes: string;
};

function CandidateForm({
  candidate, offices, onClose,
}: {
  candidate?: Candidate; offices: { id: number; name: string }[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateCandidate();
  const update = useUpdateCandidate();

  const toDateInput = (d: string | null | undefined) =>
    d ? new Date(d).toISOString().slice(0, 10) : "";

  const form = useForm<FormValues>({
    defaultValues: {
      name: candidate?.name ?? "",
      email: candidate?.email ?? "",
      role: candidate?.role ?? "",
      department: candidate?.department ?? "",
      officeId: candidate?.officeId ? String(candidate.officeId) : "",
      status: candidate?.status ?? "interviewed",
      appliedAt: toDateInput(candidate?.appliedAt),
      interviewedAt: toDateInput(candidate?.interviewedAt),
      contactedAt: toDateInput(candidate?.contactedAt),
      managerRespondedAt: toDateInput(candidate?.managerRespondedAt),
      hiredAt: toDateInput(candidate?.hiredAt),
      notes: candidate?.notes ?? "",
    },
  });

  function buildPayload(v: FormValues) {
    return {
      name: v.name,
      email: v.email || undefined,
      role: v.role || undefined,
      department: v.department || undefined,
      officeId: v.officeId ? Number(v.officeId) : undefined,
      status: v.status,
      appliedAt: v.appliedAt || undefined,
      interviewedAt: v.interviewedAt || undefined,
      contactedAt: v.contactedAt || undefined,
      managerRespondedAt: v.managerRespondedAt || undefined,
      hiredAt: v.hiredAt || undefined,
      notes: v.notes || undefined,
    };
  }

  function onSubmit(v: FormValues) {
    const payload = buildPayload(v);
    if (candidate) {
      update.mutate(
        { id: candidate.id, data: payload },
        {
          onSuccess: () => {
            qc.invalidateQueries({ queryKey: getListCandidatesQueryKey() });
            qc.invalidateQueries({ queryKey: ["/api/analytics"] });
            toast({ title: "Candidate updated" });
            onClose();
          },
          onError: () => toast({ title: "Failed to update", variant: "destructive" }),
        }
      );
    } else {
      create.mutate(
        { data: payload as Parameters<typeof create.mutate>[0]["data"] },
        {
          onSuccess: () => {
            qc.invalidateQueries({ queryKey: getListCandidatesQueryKey() });
            qc.invalidateQueries({ queryKey: ["/api/analytics"] });
            toast({ title: "Candidate added" });
            onClose();
          },
          onError: () => toast({ title: "Failed to create", variant: "destructive" }),
        }
      );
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
              <FormControl><Input data-testid="input-email" placeholder="email@example.com" {...field} /></FormControl>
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
          <FormField control={form.control} name="status" render={({ field }) => (
            <FormItem className="col-span-2">
              <FormLabel>Status *</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger data-testid="select-status"><SelectValue /></SelectTrigger>
                </FormControl>
                <SelectContent>
                  {STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </FormItem>
          )} />
          {(["appliedAt", "interviewedAt", "contactedAt", "managerRespondedAt", "hiredAt"] as const).map((f) => (
            <FormField key={f} control={form.control} name={f} render={({ field }) => (
              <FormItem>
                <FormLabel className="text-xs capitalize">{f.replace(/At$/, "").replace(/([A-Z])/g, " $1")}</FormLabel>
                <FormControl><Input data-testid={`input-${f}`} type="date" {...field} /></FormControl>
              </FormItem>
            )} />
          ))}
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
            {isPending ? "Saving..." : candidate ? "Update" : "Add Candidate"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export default function Pipeline() {
  const [search, setSearch] = useState("");
  const [officeId, setOfficeId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Candidate | undefined>();
  const qc = useQueryClient();
  const { toast } = useToast();

  const officeParam = officeId === "all" ? undefined : Number(officeId);
  const statusParam = statusFilter === "all" ? undefined : statusFilter;
  const dateFromParam = dateFrom || undefined;
  const dateToParam = dateTo || undefined;

  const { data: candidates, isLoading } = useListCandidates({ officeId: officeParam, status: statusParam, dateFrom: dateFromParam, dateTo: dateToParam });
  const { data: offices } = useListOffices();
  const { data: pipeline } = useGetPipelineStats({ officeId: officeParam, dateFrom: dateFromParam, dateTo: dateToParam });
  const deleteCandidate = useDeleteCandidate();

  const pipelineCards = [
    { label: "Interviewed", value: pipeline?.interviewed, icon: UserCheck, color: "text-blue-600", bg: "bg-blue-50" },
    { label: "Approved", value: pipeline?.approved, icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
    { label: "Pending Manager", value: pipeline?.pendingManager, icon: Clock, color: "text-amber-600", bg: "bg-amber-50" },
    { label: "Hired", value: pipeline?.hired, icon: TrendingUp, color: "text-violet-600", bg: "bg-violet-50" },
  ];

  const filtered = (candidates ?? []).filter((c) =>
    !search || c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.role?.toLowerCase().includes(search.toLowerCase()))
  );

  function handleDelete(id: number) {
    if (!confirm("Delete this candidate?")) return;
    deleteCandidate.mutate({ id }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListCandidatesQueryKey() });
        qc.invalidateQueries({ queryKey: ["/api/analytics"] });
        toast({ title: "Candidate deleted" });
      },
    });
  }

  function openCreate() { setEditing(undefined); setDialogOpen(true); }
  function openEdit(c: Candidate) { setEditing(c); setDialogOpen(true); }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Candidate Pipeline</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Track every candidate through the process</p>
        </div>
        <Button onClick={openCreate} data-testid="button-add-candidate" className="gap-2">
          <Plus className="w-4 h-4" /> Add Candidate
        </Button>
      </div>

      {/* Pipeline KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {pipelineCards.map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="bg-card border border-border rounded-xl p-4 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg ${bg} flex items-center justify-center flex-shrink-0`}>
              <Icon className={`w-4 h-4 ${color}`} />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
              <p className="text-2xl font-bold text-foreground">{value ?? "—"}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input data-testid="input-search" className="pl-9" placeholder="Search name or role..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger data-testid="filter-status" className="w-44 bg-card"><SelectValue placeholder="All statuses" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={officeId} onValueChange={setOfficeId}>
          <SelectTrigger data-testid="filter-office" className="w-44 bg-card"><SelectValue placeholder="All offices" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All offices</SelectItem>
            {offices?.map((o) => <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input data-testid="filter-date-from" type="date" className="w-36 bg-card text-sm" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <Input data-testid="filter-date-to" type="date" className="w-36 bg-card text-sm" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
      </div>

      {/* Table */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/50">
            <tr>
              {["Candidate", "Role", "Office", "Status", "Applied", "Interviewed", "Hired", ""].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-muted-foreground uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {isLoading ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">Loading...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">No candidates found</td></tr>
            ) : filtered.map((c) => {
              const sm = statusMeta(c.status);
              return (
                <tr key={c.id} data-testid={`row-candidate-${c.id}`} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{c.name}</p>
                    {c.email && <p className="text-xs text-muted-foreground">{c.email}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <p>{c.role ?? "—"}</p>
                    {c.department && <p className="text-xs text-muted-foreground">{c.department}</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{c.officeName ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${sm.color}`}>
                      {sm.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(c.appliedAt)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(c.interviewedAt)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDate(c.hiredAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(c)} data-testid={`button-edit-${c.id}`}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => handleDelete(c.id)} data-testid={`button-delete-${c.id}`}>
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
          {filtered.length} candidate{filtered.length !== 1 ? "s" : ""}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Candidate" : "Add Candidate"}</DialogTitle>
          </DialogHeader>
          <CandidateForm candidate={editing} offices={offices ?? []} onClose={() => setDialogOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
