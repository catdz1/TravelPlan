import { useAuth } from "@/components/providers/AuthProvider";
import { tripKeys } from "@/lib/trip-queries";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api } from "@/services/api";
import { Modal, ModalCancel, useModalSubmission } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

export function DeleteTrip({ id }: { id: string }) {
  const [open, show] = useState(false);
  const { user } = useAuth();
  const client = useQueryClient();
  const router = useRouter();
  const submission = useModalSubmission();
  const remove = useMutation({
    mutationFn: () => api("trips/" + id, "DELETE"),
    onSuccess: async () => {
      client.removeQueries({ queryKey: tripKeys.trip(user?.id, id) });
      await client.invalidateQueries({ queryKey: tripKeys.trips(user?.id) });
      router.replace("/workspace/itinerary");
    },
  });
  return <>
    <button className="text-danger" onClick={() => show(true)}><Trash2 size={16}/>Xóa chuyến đi</button>
    {open && <Modal open busy={submission.busy} title="Xóa chuyến đi" onClose={() => show(false)}>
      <p>Toàn bộ lịch trình, ghi chú và danh sách đồ cần mang sẽ bị xóa vĩnh viễn.</p>
      {remove.error && <p role="alert" className="text-danger">{remove.error.message}</p>}
      <div className="mt-6 flex justify-end gap-4"><ModalCancel />
        <Button disabled={submission.busy} className="bg-danger!" onClick={() => remove.mutate(undefined, submission.start())}>Xác nhận xóa</Button></div>
    </Modal>}
  </>;
}
