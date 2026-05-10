import { useState } from "react";
import { Plus, Pencil, Trash2, Building2 } from "lucide-react";
import {
  useListOffices,
  useCreateOffice,
  useUpdateOffice,
  useDeleteOffice,
  getListOfficesQueryKey,
} from "@workspace/api-client-react";
import type { Office } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";

type FormValues = { name: string; city: string; country: string };

function OfficeForm({ office, onClose }: { office?: Office; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateOffice();
  const update = useUpdateOffice();

  const form = useForm<FormValues>({
    defaultValues: {
      name: office?.name ?? "",
      city: office?.city ?? "",
      country: office?.country ?? "",
    },
  });

  function onSubmit(v: FormValues) {
    const payload = {
      name: v.name,
      city: v.city || undefined,
      country: v.country || undefined,
    };
    if (office) {
      update.mutate({ id: office.id, data: payload }, {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getListOfficesQueryKey() });
          qc.invalidateQueries({ queryKey: ["/api/analytics"] });
          toast({ title: "Office updated" });
          onClose();
        },
        onError: () => toast({ title: "Failed to update", variant: "destructive" }),
      });
    } else {
      create.mutate({ data: payload }, {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getListOfficesQueryKey() });
          qc.invalidateQueries({ queryKey: ["/api/analytics"] });
          toast({ title: "Office added" });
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
        <FormField control={form.control} name="name" rules={{ required: "Name required" }} render={({ field }) => (
          <FormItem>
            <FormLabel>Office Name *</FormLabel>
            <FormControl><Input data-testid="input-office-name" placeholder="e.g. New York HQ" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={form.control} name="city" render={({ field }) => (
          <FormItem>
            <FormLabel>City</FormLabel>
            <FormControl><Input data-testid="input-city" placeholder="e.g. New York" {...field} /></FormControl>
          </FormItem>
        )} />
        <FormField control={form.control} name="country" render={({ field }) => (
          <FormItem>
            <FormLabel>Country</FormLabel>
            <FormControl><Input data-testid="input-country" placeholder="e.g. USA" {...field} /></FormControl>
          </FormItem>
        )} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={isPending} data-testid="button-submit">
            {isPending ? "Saving..." : office ? "Update Office" : "Add Office"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

export default function Settings() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Office | undefined>();
  const { data: offices, isLoading } = useListOffices();
  const qc = useQueryClient();
  const { toast } = useToast();
  const deleteOffice = useDeleteOffice();

  function handleDelete(id: number) {
    if (!confirm("Delete this office? Any associated candidates and employees will lose their office assignment.")) return;
    deleteOffice.mutate({ id }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListOfficesQueryKey() });
        qc.invalidateQueries({ queryKey: ["/api/analytics"] });
        toast({ title: "Office deleted" });
      },
    });
  }

  return (
    <div className="p-6 space-y-5 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Offices</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Manage your office locations for filtering and breakdowns</p>
        </div>
        <Button onClick={() => { setEditing(undefined); setDialogOpen(true); }} data-testid="button-add-office" className="gap-2">
          <Plus className="w-4 h-4" /> Add Office
        </Button>
      </div>

      <div className="space-y-2">
        {isLoading ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center text-muted-foreground">Loading...</div>
        ) : (offices ?? []).length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-10 text-center">
            <Building2 className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No offices yet. Add your first office to enable filtering.</p>
          </div>
        ) : (offices ?? []).map((office) => (
          <div key={office.id} data-testid={`card-office-${office.id}`}
            className="bg-card border border-border rounded-xl px-5 py-4 flex items-center justify-between hover:border-primary/30 transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4 text-blue-600" />
              </div>
              <div>
                <p className="font-medium text-foreground">{office.name}</p>
                {(office.city || office.country) && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {[office.city, office.country].filter(Boolean).join(", ")}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => { setEditing(office); setDialogOpen(true); }} data-testid={`button-edit-${office.id}`}>
                <Pencil className="w-3.5 h-3.5" />
              </Button>
              <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDelete(office.id)} data-testid={`button-delete-${office.id}`}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Office" : "Add Office"}</DialogTitle>
          </DialogHeader>
          <OfficeForm office={editing} onClose={() => setDialogOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
