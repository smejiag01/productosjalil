import PageHeader from "@/components/ui/PageHeader";
import FormularioPedido from "./FormularioPedido";

export const dynamic = "force-dynamic";

export default function NuevoPedidoPage() {
  return (
    <div>
      <PageHeader
        title="Nuevo pedido"
        subtitle="Toma el pedido de un cliente por teléfono o WhatsApp. Los precios son los de su lista."
        back={{ href: "/pedidos", label: "Volver a pedidos" }}
      />
      <FormularioPedido />
    </div>
  );
}
