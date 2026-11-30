import { redirect } from "next/navigation";

// El producto terminado se ve directamente en Inventarios.
export default function ProductoTerminadoPage() {
  redirect("/inventarios");
}
