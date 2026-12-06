import { useState, type ComponentType, type SVGProps } from "react";

import * as Icons from "@/components/icons";
import { PageHeader } from "@/components/layout/PageHeader";
import { ThemeSwitch } from "@/components/layout/ThemeSwitch";
import { Alert } from "@/components/ui/Alert";
import { Badge, MethodBadge, StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Kbd } from "@/components/ui/Kbd";
import { Loader } from "@/components/ui/Loader";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { Table, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/Table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { Textarea } from "@/components/ui/Textarea";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/Tooltip";

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

const ICON_GROUPS: Array<[string, string]> = [
  ["Navegación (Solar Bold Duotone)", "Nav"],
  ["Estados vacíos (Solar Bold Duotone)", "Illustration"],
  ["Acciones (Solar Linear y Tabler)", "Icon"],
];

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

const SAMPLE_ROUTES: Array<{
  method: (typeof METHODS)[number];
  path: string;
  count: number;
  active: boolean;
}> = [
  { method: "GET", path: "/books", count: 1, active: true },
  { method: "GET", path: "/books/{id}", count: 2, active: true },
  { method: "POST", path: "/books", count: 1, active: false },
];

/**
 * Development-only catalog of every shared component and icon, in the active theme. Used to
 * review the design system; it is not part of production builds.
 */
export function UiKitPage() {
  const [format, setFormat] = useState<"page" | "offset" | "cursor">("page");
  const [enabled, setEnabled] = useState(true);
  const icons = Object.entries(Icons as Record<string, IconComponent>);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Kit de interfaz"
        description="Componentes e iconos compartidos con los tokens de la marca. Cambia el tema para revisarlos en claro y oscuro."
        actions={<ThemeSwitch />}
      />

      {ICON_GROUPS.map(([title, prefix]) => (
        <Card key={prefix}>
          <CardHeader title={title} />
          <CardBody className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
            {icons
              .filter(([name]) => name.startsWith(prefix))
              .map(([name, Icon]) => (
                <div
                  key={name}
                  className="flex flex-col items-center gap-2 rounded-lg border border-line px-2 py-4 text-center"
                >
                  <Icon
                    className={prefix === "Icon" ? "size-5 text-fg" : "size-7 text-brand-text"}
                    aria-hidden
                  />
                  <span className="font-mono text-[10px] break-all text-fg-subtle">
                    {name.replace(prefix, "")}
                  </span>
                </div>
              ))}
          </CardBody>
        </Card>
      ))}

      <div className="grid gap-8 lg:grid-cols-2">
        <Card>
          <CardHeader title="Botones" />
          <CardBody className="flex flex-wrap items-center gap-3">
            <Button>
              <Icons.IconAdd className="size-4" /> Nuevo proyecto
            </Button>
            <Button variant="secondary">Secundario</Button>
            <Button variant="ghost">Fantasma</Button>
            <Button disabled>Deshabilitado</Button>
            <Button size="sm" variant="secondary">
              Pequeño
            </Button>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Badges y métodos" />
          <CardBody className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Badge>Neutral</Badge>
              <Badge tone="brand">Marca</Badge>
              <Badge tone="success" dot>
                Activo
              </Badge>
              <Badge tone="warning" dot>
                Expira pronto
              </Badge>
              <Badge tone="danger" dot>
                Desactivado
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {METHODS.map((method) => (
                <MethodBadge key={method} method={method} />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {[200, 201, 204, 304, 404, 422, 500, 503].map((status) => (
                <StatusBadge key={status} status={status} />
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Formularios" />
          <CardBody className="flex flex-col gap-4">
            <Field label="Nombre del proyecto" hint="Visible solo para ti.">
              {(control) => <Input {...control} placeholder="Bookstore" />}
            </Field>
            <Field label="Ruta" error="Debe empezar por /">
              {(control) => <Input {...control} defaultValue="books" className="font-mono" />}
            </Field>
            <Field label="Paginación">
              {(control) => (
                <Select
                  {...control}
                  value={format}
                  onValueChange={setFormat}
                  options={[
                    { value: "page", label: "Página (?page=2)" },
                    { value: "offset", label: "Desplazamiento (?offset=20)" },
                    { value: "cursor", label: "Cursor (?cursor=abc)" },
                  ]}
                />
              )}
            </Field>
            <Field label="Descripción">{(control) => <Textarea {...control} />}</Field>
            <div className="flex items-center justify-between gap-4 text-sm">
              <label htmlFor="ui-kit-switch">Endpoint activo</label>
              <Switch id="ui-kit-switch" checked={enabled} onCheckedChange={setEnabled} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Superposiciones y avisos" />
          <CardBody className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-3">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="secondary">Abrir diálogo</Button>
                </DialogTrigger>
                <DialogContent
                  title="Eliminar endpoint"
                  description="GET /books/{id} dejará de responder. Esta acción no se puede deshacer."
                  footer={
                    <>
                      <DialogClose asChild>
                        <Button variant="secondary">Cancelar</Button>
                      </DialogClose>
                      <DialogClose asChild>
                        <Button>Eliminar</Button>
                      </DialogClose>
                    </>
                  }
                />
              </Dialog>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary">
                    Menú <Icons.IconChevronDown className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem icon={<Icons.IconEdit />}>Editar</DropdownMenuItem>
                  <DropdownMenuItem icon={<Icons.IconCopy />}>Duplicar</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem icon={<Icons.IconDelete />} tone="danger">
                    Eliminar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Tooltip content="Copia la URL base">
                <Button variant="ghost">Tooltip</Button>
              </Tooltip>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                variant="secondary"
                onClick={() => toast.success("Proyecto creado", "Bookstore ya está disponible.")}
              >
                Toast de éxito
              </Button>
              <Button
                variant="secondary"
                onClick={() => toast.error("No se pudo guardar", "Revisa los campos marcados.")}
              >
                Toast de error
              </Button>
            </div>
            <Alert tone="danger">Usuario o contraseña incorrectos.</Alert>
            <Alert>La URL pública cambia al regenerarla.</Alert>
            <div className="flex items-center gap-2 rounded-md bg-subtle px-3 py-2 font-mono text-sm">
              <span className="flex-1 truncate">https://mockupapi.dev/m/k3x9q2</span>
              <CopyButton value="https://mockupapi.dev/m/k3x9q2" />
            </div>
            <p className="flex items-center gap-1.5 text-sm text-fg-muted">
              Buscar <Kbd>Ctrl</Kbd>
              <Kbd>K</Kbd>
            </p>
          </CardBody>
        </Card>
      </div>

      <Card>
        <Tabs defaultValue="table" className="px-5 pt-3">
          <TabsList>
            <TabsTrigger value="table">Tabla</TabsTrigger>
            <TabsTrigger value="empty">Estado vacío</TabsTrigger>
            <TabsTrigger value="loading">Cargando</TabsTrigger>
          </TabsList>
          <TabsContent value="table" className="-mx-5">
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>Método</TableHeaderCell>
                  <TableHeaderCell>Ruta</TableHeaderCell>
                  <TableHeaderCell>Respuestas</TableHeaderCell>
                  <TableHeaderCell>Estado</TableHeaderCell>
                </tr>
              </TableHead>
              <tbody>
                {SAMPLE_ROUTES.map(({ method, path, count, active }) => (
                  <TableRow key={`${method} ${path}`}>
                    <TableCell>
                      <MethodBadge method={method} />
                    </TableCell>
                    <TableCell className="font-mono">{path}</TableCell>
                    <TableCell>{count}</TableCell>
                    <TableCell>
                      <Badge tone={active ? "success" : "neutral"} dot>
                        {active ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </tbody>
            </Table>
          </TabsContent>
          <TabsContent value="empty">
            <EmptyState
              icon={Icons.IllustrationRoute}
              title="Aún no hay endpoints"
              description="Crea tu primera ruta o genera un recurso con datos realistas."
              action={<Button>Nuevo endpoint</Button>}
            />
          </TabsContent>
          <TabsContent value="loading" className="flex flex-col gap-3 pb-5">
            <Loader label="Cargando" className="size-10" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}
