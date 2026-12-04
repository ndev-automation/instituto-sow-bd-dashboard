"use client";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function GraficoIdades({ dados, minima, maxima }: { dados: { idade: number; criancas: number }[]; minima: number; maxima: number }) {
  const total = dados.reduce((s, d) => s + d.criancas, 0);
  const fora = dados.filter((d) => d.idade < minima || d.idade > maxima).reduce((s, d) => s + d.criancas, 0);
  return (
    <figure>
      <div className="h-52" role="img" aria-label={`Crianças por idade. Total de ${total}, sendo ${fora} fora da faixa de ${minima} a ${maxima} anos.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dados} margin={{ top: 8, right: 4, bottom: 0, left: -22 }} barCategoryGap="22%">
            <XAxis dataKey="idade" tickLine={false} axisLine={{ stroke: "#e4dbd3" }} tick={{ fill: "#655d66", fontSize: 12 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#655d66", fontSize: 12 }} />
            <Tooltip
              cursor={{ fill: "#f3eee8" }}
              formatter={(v) => [`${v} crianças`, ""]}
              labelFormatter={(l) => `${l} anos`}
              separator=""
              contentStyle={{ border: "1px solid #e4dbd3", borderRadius: 8, background: "#fffdfa", fontSize: 13, color: "#321d36" }}
            />
            <Bar dataKey="criancas" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {dados.map((d) => (
                <Cell key={d.idade} fill={d.idade < minima || d.idade > maxima ? "#b68e56" : "#562566"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-mudo">
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm bg-roxo" /> Dentro da faixa ({minima} a {maxima} anos)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm bg-ouro" /> Fora da faixa: {fora}
        </span>
      </figcaption>
    </figure>
  );
}
