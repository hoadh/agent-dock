import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { useEditorStore } from "@/stores/editor-store";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { getSchemaForType, getFieldsForType } from "@/lib/schemas/config-schemas";
import {
  parseFrontmatter,
  serializeFrontmatter,
} from "@/lib/parsers/frontmatter";
import { FormFieldRenderer } from "./form-fields";

export function FormEditor() {
  const content = useEditorStore((s) => s.content);
  const updateContent = useEditorStore((s) => s.updateContent);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const selectedItemId = useSidebarStore((s) => s.selectedItemId);
  const getById = useRegistryStore((s) => s.getById);

  const configItem = selectedItemId ? getById(selectedItemId) : null;
  const componentType = configItem?.component_type || "skill";

  const schema = useMemo(() => getSchemaForType(componentType), [componentType]);
  const fields = useMemo(
    () => getFieldsForType(componentType),
    [componentType],
  );

  const parsed = useMemo(() => parseFrontmatter(content), [content]);

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: parsed.frontmatter,
  });

  // Reset form when switching tabs
  useEffect(() => {
    form.reset(parsed.frontmatter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTabId]);

  const handleFieldChange = () => {
    const values = form.getValues();
    const newContent = serializeFrontmatter(
      values as Record<string, unknown>,
      parsed.body,
    );
    updateContent(newContent);
  };

  if (fields.length === 0) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        No form schema available for this config type. Use raw editor.
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-4">
        <Form {...form}>
          <form onChange={handleFieldChange} className="space-y-4">
            {fields.map((fieldMeta) => (
              <FormField
                key={fieldMeta.name}
                control={form.control}
                name={fieldMeta.name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">
                      {fieldMeta.label}
                      {fieldMeta.required && (
                        <span className="text-destructive ml-1">*</span>
                      )}
                    </FormLabel>
                    <FormControl>
                      <FormFieldRenderer meta={fieldMeta} field={field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </form>
        </Form>

        <div className="mt-6">
          <label className="text-xs font-medium">Body (Markdown)</label>
          <textarea
            className="w-full mt-1 min-h-[200px] rounded-md border bg-background p-3 text-sm font-mono resize-y"
            value={parsed.body}
            onChange={(e) => {
              const newContent = serializeFrontmatter(
                form.getValues() as Record<string, unknown>,
                e.target.value,
              );
              updateContent(newContent);
            }}
          />
        </div>
      </div>
    </ScrollArea>
  );
}
