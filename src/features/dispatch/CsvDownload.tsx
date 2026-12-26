import { Button } from "@/ui";
import { Icon } from "@/ui/icons";

export function CsvDownload({ text, file, label, compact }: { text: string; file: string; label: string; compact?: boolean }) {
  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = file;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return <Button variant="secondary" onClick={download} aria-label={label} title={label} icon={<Icon name="download" />}>
    <span className={compact ? "hidden sm:inline" : undefined}>{label}</span>
  </Button>;
}
