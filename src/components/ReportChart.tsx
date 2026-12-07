import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import type { EChartsOption } from "echarts";
import { useTheme } from "../context/ThemeContext";
import type { ReportStats } from "../types";

function shortLabel(value: string, max = 22) {
  const text = value.trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function money(value: number) {
  return `S/ ${value.toFixed(2)}`;
}

function useChartColors() {
  const { theme } = useTheme();
  const dark = theme === "dark";
  return useMemo(() => ({
    text: dark ? "#f5f5f4" : "#1c1917",
    muted: dark ? "#a8a29e" : "#78716c",
    line: dark ? "#333333" : "#e7e5e4",
    split: dark ? "rgba(255,255,255,0.08)" : "rgba(28,25,23,0.08)",
    tooltipBg: dark ? "#1c1c1c" : "#ffffff",
    accent: "#f97316",
    accentHot: "#ea580c",
    ok: dark ? "#4ade80" : "#15803d",
    warn: dark ? "#fbbf24" : "#b45309",
    sales: "#f97316",
    cost: dark ? "#fb923c" : "#c2410c",
    profit: dark ? "#4ade80" : "#15803d",
    palette: [
      "#f97316",
      "#ea580c",
      "#c2410c",
      "#fb923c",
      "#fdba74",
      "#78716c",
      "#a8a29e",
      "#292524",
    ],
  }), [dark]);
}

function baseOption(colors: ReturnType<typeof useChartColors>): EChartsOption {
  return {
    backgroundColor: "transparent",
    textStyle: {
      fontFamily: "Inter, sans-serif",
      color: colors.text,
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: colors.tooltipBg,
      borderColor: colors.line,
      textStyle: { color: colors.text, fontSize: 12 },
    },
    legend: {
      textStyle: { color: colors.muted },
      top: 0,
    },
    grid: {
      left: 8,
      right: 16,
      top: 40,
      bottom: 28,
      containLabel: true,
    },
  };
}

export function ProfitChart({ rows }: { rows: ReportStats["by_profit"] }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(() => {
    const names = rows.map((row) => row.name);
    return {
      ...baseOption(colors),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const title = names[Number(list[0]?.dataIndex) || 0] || "";
          const lines = list.map((item) => {
            const value = Number(item.value) || 0;
            return `${item.marker} ${item.seriesName}: ${money(value)}`;
          });
          return [title, ...lines].join("<br/>");
        },
      },
      legend: {
        data: ["Ventas", "Costo", "Ganancia"],
        textStyle: { color: colors.muted },
      },
      dataZoom: rows.length > 6 ? [{ type: "inside", yAxisIndex: 0 }] : [],
      yAxis: {
        type: "category",
        data: names.map((name) => shortLabel(name)),
        inverse: true,
        axisLabel: { color: colors.muted, fontSize: 11 },
        axisLine: { lineStyle: { color: colors.line } },
        axisTick: { show: false },
      },
      xAxis: {
        type: "value",
        axisLabel: {
          color: colors.muted,
          formatter: (value: number) => `S/ ${value}`,
        },
        splitLine: { lineStyle: { color: colors.split } },
        axisLine: { show: false },
      },
      series: [
        {
          name: "Ventas",
          type: "bar",
          data: rows.map((row) => row.sales),
          itemStyle: { color: colors.sales, borderRadius: [0, 4, 4, 0] },
          barMaxWidth: 14,
        },
        {
          name: "Costo",
          type: "bar",
          data: rows.map((row) => row.prep_cost),
          itemStyle: { color: colors.cost, borderRadius: [0, 4, 4, 0] },
          barMaxWidth: 14,
        },
        {
          name: "Ganancia",
          type: "line",
          data: rows.map((row) => row.profit),
          symbol: "circle",
          symbolSize: 8,
          itemStyle: { color: colors.profit },
          lineStyle: { width: 2, color: colors.profit },
        },
      ],
    };
  }, [rows, colors]);

  if (!rows.length) return <div className="empty">Aún no hay datos para graficar</div>;
  return (
    <ReactECharts
      option={option}
      style={{ height: Math.max(320, rows.length * 42) }}
      notMerge
    />
  );
}

export function SoldChart({ rows }: { rows: ReportStats["by_sold"] }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(() => {
    const names = rows.map((row) => row.name);
    return {
      ...baseOption(colors),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const index = Number(list[0]?.dataIndex) || 0;
          const row = rows[index];
          const title = names[index] || "";
          return `${title}<br/>${list[0]?.marker} Vendidos: ${row?.quantity ?? 0}<br/>Ventas: ${money(row?.sales ?? 0)}`;
        },
      },
      legend: { show: false },
      dataZoom: rows.length > 8 ? [{ type: "inside", yAxisIndex: 0 }] : [],
      yAxis: {
        type: "category",
        data: names.map((name) => shortLabel(name)),
        inverse: true,
        axisLabel: { color: colors.muted, fontSize: 11 },
        axisLine: { lineStyle: { color: colors.line } },
        axisTick: { show: false },
      },
      xAxis: {
        type: "value",
        minInterval: 1,
        axisLabel: { color: colors.muted },
        splitLine: { lineStyle: { color: colors.split } },
        axisLine: { show: false },
      },
      series: [
        {
          type: "bar",
          data: rows.map((row) => row.quantity),
          itemStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 1,
              y2: 0,
              colorStops: [
                { offset: 0, color: colors.accent },
                { offset: 1, color: colors.accentHot },
              ],
            },
            borderRadius: [0, 6, 6, 0],
          },
          barMaxWidth: 18,
        },
      ],
    };
  }, [rows, colors]);

  if (!rows.length) return <div className="empty">Aún no hay datos para graficar</div>;
  return (
    <ReactECharts
      option={option}
      style={{ height: Math.max(320, rows.length * 38) }}
      notMerge
    />
  );
}

export function TablesChart({ rows }: { rows: ReportStats["by_tables"] }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(() => {
    return {
      ...baseOption(colors),
      tooltip: {
        trigger: "item",
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const item = Array.isArray(params) ? params[0] : params;
          return `${item.name}<br/>${item.marker} ${item.value} pedidos (${item.percent}%)`;
        },
      },
      legend: {
        type: "scroll",
        orient: "vertical",
        right: 0,
        top: "middle",
        textStyle: { color: colors.muted },
      },
      series: [
        {
          type: "pie",
          radius: ["42%", "68%"],
          center: ["38%", "52%"],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: "transparent", borderWidth: 2 },
          label: { color: colors.text, formatter: "{b}\n{c}" },
          data: rows.map((row, index) => ({
            name: row.label,
            value: row.orders,
            itemStyle: { color: colors.palette[index % colors.palette.length] },
          })),
        },
      ],
    };
  }, [rows, colors]);

  if (!rows.length) return <div className="empty">Aún no hay datos para graficar</div>;
  return <ReactECharts option={option} style={{ height: 360 }} notMerge />;
}

export function IngredientCostChart({
  rows,
}: {
  rows: Array<{ name: string; line_cost: number }>;
}) {
  const colors = useChartColors();
  const data = rows.filter((row) => row.line_cost > 0);
  const option = useMemo<EChartsOption>(() => {
    return {
      ...baseOption(colors),
      tooltip: {
        trigger: "item",
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const item = Array.isArray(params) ? params[0] : params;
          return `${item.name}<br/>${item.marker} ${money(Number(item.value) || 0)} (${item.percent}%)`;
        },
      },
      legend: { show: false },
      series: [
        {
          type: "pie",
          radius: ["48%", "72%"],
          label: { color: colors.muted, formatter: "{b}" },
          data: data.map((row, index) => ({
            name: row.name,
            value: Number(row.line_cost.toFixed(2)),
            itemStyle: { color: colors.palette[index % colors.palette.length] },
          })),
        },
      ],
    };
  }, [data, colors]);

  if (!data.length) return null;
  return <ReactECharts option={option} style={{ height: 260 }} notMerge />;
}
