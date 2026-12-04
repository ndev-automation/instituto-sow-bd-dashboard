import { exigir } from "@/lib/auth/sessao";
import { Moldura } from "@/componentes/moldura";

export const metadata = { title: "Voluntariado" };

export default async function Pagina() {
  const sessao = await exigir("voluntario");
  return (
    <Moldura sessao={sessao}>
      <h1 className="font-serif text-[2.1rem] leading-tight tracking-tight text-ameixa">Olá, {sessao.nome.split(" ")[0]}</h1>
      <p className="mt-3 max-w-prose text-mudo">
        A lista do seu ônibus e a conferência de embarque aparecem aqui quando a equipe fechar o transporte da edição.
      </p>
    </Moldura>
  );
}
