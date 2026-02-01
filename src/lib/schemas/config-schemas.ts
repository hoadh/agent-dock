import { z } from "zod";
import type { ComponentType } from "@/lib/types";

export const skillSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  version: z.string().optional(),
  dependencies: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
});

export const commandSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  arguments: z.array(z.string()).optional(),
});

export const agentSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  model: z.string().optional(),
  tools: z.array(z.string()).optional(),
});

export const hookSchema = z.object({
  event: z.string().optional(),
  matcher: z.string().optional(),
  timeout: z.number().optional(),
  command: z.string().optional(),
});

export const genericSchema = z.record(z.string(), z.unknown());

export function getSchemaForType(type: ComponentType) {
  switch (type) {
    case "skill":
      return skillSchema;
    case "command":
      return commandSchema;
    case "agent":
      return agentSchema;
    case "hook":
      return hookSchema;
    default:
      return genericSchema;
  }
}

export interface FieldMeta {
  name: string;
  type: "string" | "number" | "boolean" | "array" | "text";
  label: string;
  required: boolean;
  placeholder?: string;
}

export function getFieldsForType(type: ComponentType): FieldMeta[] {
  switch (type) {
    case "skill":
      return [
        { name: "name", type: "string", label: "Name", required: false },
        { name: "description", type: "text", label: "Description", required: false },
        { name: "version", type: "string", label: "Version", required: false, placeholder: "1.0.0" },
        { name: "dependencies", type: "array", label: "Dependencies", required: false },
        { name: "tags", type: "array", label: "Tags", required: false },
      ];
    case "command":
      return [
        { name: "name", type: "string", label: "Name", required: false },
        { name: "description", type: "text", label: "Description", required: false },
        { name: "arguments", type: "array", label: "Arguments", required: false },
      ];
    case "agent":
      return [
        { name: "name", type: "string", label: "Name", required: false },
        { name: "description", type: "text", label: "Description", required: false },
        { name: "model", type: "string", label: "Model", required: false },
        { name: "tools", type: "array", label: "Tools", required: false },
      ];
    case "hook":
      return [
        { name: "event", type: "string", label: "Event", required: false },
        { name: "matcher", type: "string", label: "Matcher", required: false },
        { name: "timeout", type: "number", label: "Timeout (ms)", required: false },
        { name: "command", type: "string", label: "Command", required: false },
      ];
    default:
      return [];
  }
}
