import { PackageOpen } from "lucide-react";
export default function EmptyState({ title = "Nothing here yet", message = "Records will appear here once you add them." }) {
  return <div className="empty-state"><span className="empty-icon"><PackageOpen size={22} /></span><strong>{title}</strong><p>{message}</p></div>;
}