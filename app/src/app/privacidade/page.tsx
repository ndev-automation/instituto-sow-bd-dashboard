import Image from "next/image";
import Link from "next/link";
import { CONTROLADOR as C, POLITICA } from "@/lib/privacidade";

export const metadata = { title: "Política de privacidade" };

function Secao({ id, titulo, children }: { id: string; titulo: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10 break-inside-avoid">
      <h2 id={id} className="font-serif text-[1.6rem] leading-tight text-ameixa">{titulo}</h2>
      <div className="mt-3 grid gap-3 text-[0.98rem] leading-relaxed text-tinta [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_li::marker]:text-ouro [&_strong]:font-semibold [&_strong]:text-ameixa">
        {children}
      </div>
    </section>
  );
}

export default function Privacidade() {
  const contato = C.email ? (
    <a href={`mailto:${C.email}`} className="font-semibold text-roxo underline underline-offset-2">{C.email}</a>
  ) : (
    "os canais oficiais do Instituto"
  );
  return (
    <div className="min-h-dvh">
      <header className="border-b border-linha bg-fundo print:hidden">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/" aria-label="Início"><Image src="/logo-sow.png" alt="Instituto SOW" width={52} height={42} className="h-[42px] w-auto" /></Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-10">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-ouro-tinta">Sistema DiverSOW DAY</p>
        <h1 className="mt-2 font-serif text-[2.4rem] leading-tight tracking-tight text-ameixa">
          Política de <em className="text-lilas">privacidade</em>
        </h1>
        <p className="mt-3 text-mudo">
          Versão {POLITICA.versao}, em vigor desde {POLITICA.vigencia}.
        </p>
        <p className="mt-6 text-[1.05rem] leading-relaxed text-tinta">
          Esta política explica, em linguagem simples, como o {C.nome} usa e protege os dados das crianças, das famílias, das
          líderes de célula e da equipe no sistema de inscrições do DiverSOW DAY, conforme a Lei Geral de Proteção de Dados
          (Lei 13.709/2018, a LGPD) e o melhor interesse da criança.
        </p>

        <Secao id="quem" titulo="Quem cuida dos dados">
          <p>
            O responsável pelos dados (controlador) é o <strong>{C.nome}</strong>
            {C.cnpj && <>, CNPJ {C.cnpj}</>}
            {C.endereco ? <>, com sede em {C.endereco}</> : <>, de {C.cidade}</>}.
          </p>
          <p>
            Para qualquer assunto sobre dados pessoais, fale com{" "}
            {C.encarregado ? <><strong>{C.encarregado}</strong>, encarregada(o) pelo tratamento de dados,</> : "o Instituto"}{" "}
            {C.email ? <>pelo e-mail {contato}</> : "pelos canais oficiais do Instituto"}.
          </p>
        </Secao>

        <Secao id="quais" titulo="Quais dados usamos">
          <ul className="grid gap-2">
            <li><strong>Da criança:</strong> nome completo, data de nascimento, sexo, idade, tamanho de camiseta, célula de que participa e as autorizações dadas pela família.</li>
            <li><strong>Cuidados especiais (opcional):</strong> alergia, uso de remédio ou necessidade de apoio, só quando a família informa, para cuidar da criança no evento.</li>
            <li><strong>Do pai, mãe ou responsável:</strong> nome, celular e parentesco com a criança.</li>
            <li><strong>Das líderes de célula:</strong> nome, celular, bairro, ponto de embarque do ônibus e dia da reunião.</li>
            <li><strong>Da equipe do Instituto:</strong> nome, e-mail de acesso e o registro do que cada pessoa alterou ou exportou no sistema.</li>
          </ul>
          <p>Não pedimos CPF, NIS nem endereço das crianças.</p>
        </Secao>

        <Secao id="para-que" titulo="Para que usamos">
          <ul className="grid gap-2">
            <li>Organizar a inscrição de cada criança no DiverSOW DAY, por célula e por edição.</li>
            <li>Planejar o transporte de ida e volta, as camisetas, a alimentação e a equipe do evento.</li>
            <li>Falar com a família ou com a líder quando for preciso, inclusive em emergência no dia do evento.</li>
            <li>Lembrar quem já participou, para facilitar a inscrição no ano seguinte.</li>
            <li>Produzir números gerais (quantas crianças, por bairro, por idade), sem identificar ninguém, para prestar contas e melhorar o evento.</li>
          </ul>
          <p>Os dados não são vendidos e não são usados para propaganda.</p>
        </Secao>

        <Secao id="base" titulo="Com que autorização">
          <ul className="grid gap-2">
            <li><strong>Crianças:</strong> com o consentimento específico de pelo menos um dos pais ou do responsável legal (art. 14 da LGPD), dado na ficha de autorização de cada edição.</li>
            <li><strong>Cuidados especiais:</strong> são dados sensíveis de saúde, usados só com o consentimento do responsável e para proteger a criança (art. 11 da LGPD).</li>
            <li><strong>Fotos e vídeos:</strong> dependem de autorização própria, separada. Quem não autoriza continua participando normalmente, e a criança é identificada para não aparecer em imagens.</li>
            <li><strong>Líderes e equipe:</strong> para executar a atividade voluntária que a pessoa aceitou fazer e pelo interesse legítimo do Instituto em organizar o evento com segurança.</li>
          </ul>
        </Secao>

        <Secao id="quem-ve" titulo="Quem pode ver">
          <ul className="grid gap-2">
            <li><strong>Coordenação do Instituto:</strong> vê todas as inscrições, para conferir e organizar o evento.</li>
            <li><strong>Equipe de conferência:</strong> vê as inscrições da edição, mas não exporta listas.</li>
            <li><strong>Líder de célula:</strong> vê só as crianças que cadastrou na própria célula, e só até o prazo da edição.</li>
            <li><strong>Transportadoras e voluntários do dia:</strong> recebem apenas o necessário para o embarque, como o nome da criança e o ônibus.</li>
          </ul>
          <p>Essas regras ficam no próprio banco de dados, e não só na tela. Cada exportação de lista com nomes fica registrada com quem exportou e quando.</p>
        </Secao>

        <Secao id="onde" titulo="Onde os dados ficam e como são protegidos">
          <ul className="grid gap-2">
            <li>O sistema e o banco de dados ficam em servidor no Brasil, com acesso só por conexão segura (HTTPS).</li>
            <li>A coordenação entra com senha e um código do celular (verificação em duas etapas). As líderes entram por um link individual que vence no prazo.</li>
            <li>Toda alteração fica registrada com autor, data e motivo.</li>
            <li>As cópias de segurança são criptografadas antes de sair do servidor e guardadas em armazenamento em nuvem da Cloudflare, que pode ficar fora do Brasil. Sem a senha do Instituto, ninguém consegue abrir essas cópias.</li>
          </ul>
        </Secao>

        <Secao id="tempo" titulo="Por quanto tempo guardamos">
          <ul className="grid gap-2">
            <li>No sistema ficam com nome a edição atual e as duas anteriores. Depois disso, os dados das crianças são apagados ou tornados anônimos, e ficam só os números gerais.</li>
            <li>Ao fim de cada edição, uma cópia criptografada é guardada por até 5 anos, para prestação de contas, e então apagada automaticamente.</li>
            <li>As cópias de segurança diárias são apagadas automaticamente depois de 30 dias.</li>
          </ul>
        </Secao>

        <Secao id="direitos" titulo="Seus direitos">
          <p>Pais, responsáveis, líderes e voluntários podem, a qualquer momento e sem custo:</p>
          <ul className="grid gap-2">
            <li>saber quais dados temos e receber uma cópia;</li>
            <li>corrigir dados errados ou desatualizados;</li>
            <li>retirar o consentimento, inclusive o de fotos e vídeos;</li>
            <li>pedir que os dados sejam apagados, quando não houver obrigação de guardá-los;</li>
            <li>tirar dúvidas sobre o uso e o compartilhamento.</li>
          </ul>
          <p>Para isso, {C.email ? <>escreva para {contato}</> : "procure o Instituto pelos canais oficiais"}. Respondemos em até 15 dias. Também é possível reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>
        </Secao>

        <Secao id="cookies" titulo="Cookies">
          <p>
            O sistema usa apenas um cookie de sessão, necessário para manter a pessoa conectada depois de entrar. Não usamos cookies
            de propaganda nem de rastreamento.
          </p>
        </Secao>

        <Secao id="mudancas" titulo="Mudanças nesta política">
          <p>Quando esta política mudar, a nova versão e a data aparecem no topo desta página. Mudanças importantes são avisadas às líderes e às famílias.</p>
        </Secao>
      </main>
    </div>
  );
}
