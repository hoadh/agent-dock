import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import type { FieldMeta } from "@/lib/schemas/config-schemas";
import type { ControllerRenderProps } from "react-hook-form";

interface FormFieldRendererProps {
  meta: FieldMeta;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  field: ControllerRenderProps<any, string>;
}

export function FormFieldRenderer({ meta, field }: FormFieldRendererProps) {
  switch (meta.type) {
    case "string":
      return (
        <Input
          {...field}
          value={field.value ?? ""}
          placeholder={meta.placeholder}
          className="h-8 text-sm"
        />
      );

    case "number":
      return (
        <Input
          {...field}
          type="number"
          value={field.value ?? ""}
          onChange={(e) => field.onChange(Number(e.target.value))}
          className="h-8 text-sm"
        />
      );

    case "boolean":
      return (
        <input
          type="checkbox"
          checked={!!field.value}
          onChange={(e) => field.onChange(e.target.checked)}
          className="h-4 w-4"
        />
      );

    case "text":
      return (
        <Textarea
          {...field}
          value={field.value ?? ""}
          className="text-sm min-h-[80px]"
        />
      );

    case "array":
      return <ArrayField field={field} placeholder={meta.placeholder} />;

    default:
      return (
        <Input
          {...field}
          value={String(field.value ?? "")}
          className="h-8 text-sm"
        />
      );
  }
}

function ArrayField({
  field,
  placeholder,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  field: ControllerRenderProps<any, string>;
  placeholder?: string;
}) {
  const [inputValue, setInputValue] = useState("");
  const items: string[] = Array.isArray(field.value) ? field.value : [];

  const addItem = () => {
    if (inputValue.trim()) {
      field.onChange([...items, inputValue.trim()]);
      setInputValue("");
    }
  };

  const removeItem = (index: number) => {
    field.onChange(items.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2">
      <Input
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            addItem();
          }
        }}
        placeholder={placeholder || "Add item..."}
        className="h-8 text-sm"
      />
      <div className="flex flex-wrap gap-1">
        {items.map((item, i) => (
          <Badge key={i} variant="secondary" className="gap-1 text-xs">
            {item}
            <button onClick={() => removeItem(i)}>
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
    </div>
  );
}
