export type Perfil = "master" | "equipe" | "voluntario" | "lider";

/** Cada perfil tem o seu painel. Ninguém entra no painel de outro perfil. */
export const PAINEL: Record<Perfil, string> = {
  master: "/dash-a",
  equipe: "/dash-e",
  voluntario: "/dash-v",
  lider: "/dash-l",
};

export const NOME_PERFIL: Record<Perfil, string> = {
  master: "Administração",
  equipe: "Equipe",
  voluntario: "Voluntariado",
  lider: "Líder de célula",
};
