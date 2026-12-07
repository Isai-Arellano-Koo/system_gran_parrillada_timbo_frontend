import { useMemo } from "react";
import ReactECharts from "echarts-for-react";
import type { EChartsOption } from "echarts";
import { useTheme } from "../context/ThemeContext";
import type { ReportStats } from "../types";

const PALETTE = [
  "#2563eb",
  "#0d9488",
  "#7c3aed",
  "#db2777",
  "#ca8a04",
  "#16a34a",
  "#0284c7",
  "#dc2626",
  "#4f46e5",
  "#0891b2",
  "#65a30d",
  "#9333ea",
  "#be185d",
  "#1d4ed8",
  "#0f766e",
  "#a16207",
];

const MODALITY_COLOR: Record<string, string> = {
  mesa: "#2563eb",
  delivery: "#0d9488",
  para_llevar: "#7c3aed",
};

function shortLabel(value: string, max = 22) {
  const text = value.trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function money(value: number) {
  return `S/ ${value.toFixed(2)}`;
}

function formatDay(value: string) {
  const [, month, day] = value.split("-");
  return `${day}/${month}`;
}

function useChartColors() {
  const { theme } = useTheme();
  const dark = theme === "dark";
  return useMemo(
    () => ({
      text: dark ? "#f5f5f4" : "#1c1917",
      muted: dark ? "#a8a29e" : "#57534e",
      line: dark ? "#3f3f46" : "#e7e5e4",
      split: dark ? "rgba(255,255,255,0.07)" : "rgba(28,25,23,0.07)",
      tooltipBg: dark ? "#18181b" : "#ffffff",
      surface: dark ? "#111111" : "#ffffff",
      sales: "#2563eb",
      cost: dark ? "#94a3b8" : "#64748b",
      profit: "#16a34a",
      area: dark ? "rgba(13,148,136,0.22)" : "rgba(13,148,136,0.16)",
      hour: "#4f46e5",
      palette: PALETTE,
    }),
    [dark]
  );
}

function baseOption(colors: ReturnType<typeof useChartColors>): EChartsOption {
  return {
    backgroundColor: "transparent",
    color: PALETTE,
    textStyle: {
      fontFamily: "Inter, sans-serif",
      color: colors.text,
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: colors.tooltipBg,
      borderColor: colors.line,
      extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
      textStyle: { color: colors.text, fontSize: 12 },
    },
    legend: {
      textStyle: { color: colors.muted },
      top: 0,
      icon: "roundRect",
      itemWidth: 12,
      itemHeight: 8,
    },
    grid: {
      left: 4,
      right: 18,
      top: 36,
      bottom: 12,
      containLabel: true,
    },
  };
}

function ChartShell({
  option,
  height,
  empty,
}: {
  option: EChartsOption;
  height: number;
  empty: boolean;
}) {
  if (empty) return <div className="empty">Aún no hay datos para graficar</div>;
  return <ReactECharts option={option} style={{ height }} notMerge />;
}

export function DailySalesChart({ rows }: { rows: NonNullable<ReportStats["by_day"]> }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(
    () => ({
      ...baseOption(colors),
      tooltip: {
        ...baseOption(colors).tooltip,
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const index = Number(list[0]?.dataIndex) || 0;
          const row = rows[index];
          return `${formatDay(row?.day || "")}<br/>Ventas: ${money(row?.sales || 0)}<br/>Platos: ${row?.quantity || 0}<br/>Pedidos: ${row?.orders || 0}`;
        },
      },
      legend: { show: false },
      xAxis: {
        type: "category",
        data: rows.map((row) => formatDay(row.day)),
        axisLabel: { color: colors.muted, fontSize: 11 },
        axisLine: { lineStyle: { color: colors.line } },
        axisTick: { show: false },
      },
      yAxis: {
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
          type: "line",
          data: rows.map((row) => row.sales),
          smooth: true,
          symbol: "circle",
          symbolSize: 7,
          itemStyle: { color: "#0d9488" },
          lineStyle: { width: 3, color: "#0d9488" },
          areaStyle: { color: colors.area },
        },
      ],
    }),
    [rows, colors]
  );

  return <ChartShell option={option} height={280} empty={!rows.some((row) => row.sales > 0)} />;
}

function axisMoney(value: number) {
  const abs = Math.abs(value);
  if (abs >= 1000) return `S/ ${(value / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `S/ ${Math.round(value)}`;
}

export function ProfitChart({ rows }: { rows: ReportStats["by_profit"] }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(() => {
    const names = rows.map((row) => row.name);
    return {
      ...baseOption(colors),
      grid: {
        left: 8,
        right: 20,
        top: 52,
        bottom: 36,
        containLabel: true,
      },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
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
        top: 4,
        left: "center",
        itemGap: 16,
        textStyle: { color: colors.muted, fontSize: 12 },
      },
      yAxis: {
        type: "category",
        data: names.map((name) => shortLabel(name, 18)),
        inverse: true,
        axisLabel: {
          color: colors.muted,
          fontSize: 11,
          width: 110,
          overflow: "truncate",
        },
        axisLine: { lineStyle: { color: colors.line } },
        axisTick: { show: false },
      },
      xAxis: {
        type: "value",
        splitNumber: 4,
        axisLabel: {
          color: colors.muted,
          fontSize: 11,
          hideOverlap: true,
          margin: 10,
          formatter: (value: number) => axisMoney(value),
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
          barMaxWidth: 12,
        },
        {
          name: "Costo",
          type: "bar",
          data: rows.map((row) => row.prep_cost),
          itemStyle: { color: colors.cost, borderRadius: [0, 4, 4, 0] },
          barMaxWidth: 12,
        },
        {
          name: "Ganancia",
          type: "line",
          data: rows.map((row) => row.profit),
          symbol: "circle",
          symbolSize: 7,
          itemStyle: { color: colors.profit },
          lineStyle: { width: 2, color: colors.profit },
        },
      ],
    };
  }, [rows, colors]);

  return (
    <ChartShell
      option={option}
      height={Math.max(320, rows.length * 44)}
      empty={!rows.length}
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
        extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const index = Number(list[0]?.dataIndex) || 0;
          const row = rows[index];
          return `${names[index] || ""}<br/>${list[0]?.marker} Vendidos: ${row?.quantity ?? 0}<br/>Ventas: ${money(row?.sales ?? 0)}`;
        },
      },
      legend: { show: false },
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
          data: rows.map((row, index) => ({
            value: row.quantity,
            itemStyle: { color: PALETTE[index % PALETTE.length], borderRadius: [0, 6, 6, 0] },
          })),
          barMaxWidth: 16,
        },
      ],
    };
  }, [rows, colors]);

  return (
    <ChartShell
      option={option}
      height={Math.max(300, rows.length * 36)}
      empty={!rows.length}
    />
  );
}

export function TablesChart({ rows }: { rows: ReportStats["by_tables"] }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(
    () => ({
      ...baseOption(colors),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const item = Array.isArray(params) ? params[0] : params;
          return `${item.name}<br/>${item.marker} ${item.value} pedidos`;
        },
      },
      legend: { show: false },
      grid: { left: 8, right: 36, top: 8, bottom: 8, containLabel: true },
      yAxis: {
        type: "category",
        data: rows.map((row) => row.label),
        inverse: true,
        axisLabel: { color: colors.text, fontSize: 12, fontWeight: 600 },
        axisLine: { show: false },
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
          data: rows.map((row, index) => ({
            value: row.orders,
            itemStyle: { color: PALETTE[index % PALETTE.length], borderRadius: [0, 8, 8, 0] },
          })),
          barMaxWidth: 18,
          label: {
            show: true,
            position: "right",
            color: colors.muted,
            fontSize: 11,
          },
        },
      ],
    }),
    [rows, colors]
  );

  return (
    <ChartShell
      option={option}
      height={Math.max(280, rows.length * 34)}
      empty={!rows.length}
    />
  );
}

export function ModalityChart({ rows }: { rows: NonNullable<ReportStats["by_modality"]> }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(
    () => ({
      ...baseOption(colors),
      tooltip: {
        trigger: "item",
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const item = Array.isArray(params) ? params[0] : params;
          return `${item.name}<br/>${item.marker} ${money(Number(item.value) || 0)} (${item.percent}%)`;
        },
      },
      legend: {
        bottom: 0,
        textStyle: { color: colors.muted },
      },
      series: [
        {
          type: "pie",
          radius: ["46%", "70%"],
          center: ["50%", "46%"],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: colors.surface, borderWidth: 3 },
          label: { color: colors.muted, formatter: "{b}\n{d}%" },
          data: rows.map((row) => ({
            name: row.label,
            value: row.sales,
            itemStyle: { color: MODALITY_COLOR[row.modality] || "#64748b" },
          })),
        },
      ],
    }),
    [rows, colors]
  );

  return <ChartShell option={option} height={320} empty={!rows.length} />;
}

export function CategoryChart({ rows }: { rows: NonNullable<ReportStats["by_category"]> }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(
    () => ({
      ...baseOption(colors),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const index = Number(list[0]?.dataIndex) || 0;
          const row = rows[index];
          return `${row?.name || ""}<br/>Ventas: ${money(row?.sales || 0)}<br/>Platos: ${row?.quantity || 0}`;
        },
      },
      legend: { show: false },
      yAxis: {
        type: "category",
        data: rows.map((row) => shortLabel(row.name, 18)),
        inverse: true,
        axisLabel: { color: colors.muted, fontSize: 11 },
        axisLine: { show: false },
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
          type: "bar",
          data: rows.map((row, index) => ({
            value: row.sales,
            itemStyle: { color: PALETTE[index % PALETTE.length], borderRadius: [0, 6, 6, 0] },
          })),
          barMaxWidth: 16,
        },
      ],
    }),
    [rows, colors]
  );

  return (
    <ChartShell
      option={option}
      height={Math.max(280, rows.length * 36)}
      empty={!rows.length}
    />
  );
}

export function WaiterChart({ rows }: { rows: NonNullable<ReportStats["by_waiter"]> }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(
    () => ({
      ...baseOption(colors),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const index = Number((Array.isArray(params) ? params[0] : params)?.dataIndex) || 0;
          const row = rows[index];
          return `${row?.name || ""}<br/>Ventas: ${money(row?.sales || 0)}<br/>Pedidos: ${row?.orders || 0}`;
        },
      },
      legend: { show: false },
      yAxis: {
        type: "category",
        data: rows.map((row) => shortLabel(row.name, 16)),
        inverse: true,
        axisLabel: { color: colors.muted, fontSize: 11 },
        axisLine: { show: false },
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
          type: "bar",
          data: rows.map((row, index) => ({
            value: row.sales,
            itemStyle: { color: PALETTE[(index + 2) % PALETTE.length], borderRadius: [0, 6, 6, 0] },
          })),
          barMaxWidth: 16,
        },
      ],
    }),
    [rows, colors]
  );

  return (
    <ChartShell
      option={option}
      height={Math.max(280, rows.length * 38)}
      empty={!rows.length}
    />
  );
}

export function HourChart({ rows }: { rows: NonNullable<ReportStats["by_hour"]> }) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(
    () => ({
      ...baseOption(colors),
      tooltip: {
        ...baseOption(colors).tooltip,
        formatter: (params) => {
          const list = Array.isArray(params) ? params : [params];
          const index = Number(list[0]?.dataIndex) || 0;
          const row = rows[index];
          return `${row?.label || ""}<br/>Ventas: ${money(row?.sales || 0)}<br/>Platos: ${row?.quantity || 0}`;
        },
      },
      legend: { show: false },
      xAxis: {
        type: "category",
        data: rows.map((row) => String(row.hour).padStart(2, "0")),
        axisLabel: { color: colors.muted, fontSize: 10, interval: 1 },
        axisLine: { lineStyle: { color: colors.line } },
        axisTick: { show: false },
      },
      yAxis: {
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
          type: "bar",
          data: rows.map((row) => row.sales),
          itemStyle: { color: colors.hour, borderRadius: [6, 6, 0, 0] },
          barMaxWidth: 14,
        },
      ],
    }),
    [rows, colors]
  );

  return <ChartShell option={option} height={280} empty={!rows.some((row) => row.sales > 0)} />;
}

export function MarginChart({
  rows,
  tone,
}: {
  rows: NonNullable<ReportStats["by_margin_low"]>;
  tone: "low" | "high";
}) {
  const colors = useChartColors();
  const option = useMemo<EChartsOption>(
    () => ({
      ...baseOption(colors),
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
        textStyle: { color: colors.text, fontSize: 12 },
        formatter: (params) => {
          const index = Number((Array.isArray(params) ? params[0] : params)?.dataIndex) || 0;
          const row = rows[index];
          return `${row?.name || ""}<br/>Margen: ${row?.margin_percent.toFixed(1)} %<br/>Ganancia: ${money(row?.profit || 0)}`;
        },
      },
      legend: { show: false },
      yAxis: {
        type: "category",
        data: rows.map((row) => shortLabel(row.name)),
        inverse: true,
        axisLabel: { color: colors.muted, fontSize: 11 },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      xAxis: {
        type: "value",
        axisLabel: {
          color: colors.muted,
          formatter: (value: number) => `${value} %`,
        },
        splitLine: { lineStyle: { color: colors.split } },
        axisLine: { show: false },
      },
      series: [
        {
          type: "bar",
          data: rows.map((row) => ({
            value: row.margin_percent,
            itemStyle: {
              color: tone === "low" ? "#dc2626" : "#16a34a",
              borderRadius: [0, 6, 6, 0],
            },
          })),
          barMaxWidth: 16,
        },
      ],
    }),
    [rows, colors, tone]
  );

  return (
    <ChartShell
      option={option}
      height={Math.max(260, rows.length * 36)}
      empty={!rows.length}
    />
  );
}

export function IngredientCostChart({
  rows,
}: {
  rows: Array<{ name: string; line_cost: number }>;
}) {
  const colors = useChartColors();
  const data = rows.filter((row) => row.line_cost > 0);
  const option = useMemo<EChartsOption>(
    () => ({
      ...baseOption(colors),
      tooltip: {
        trigger: "item",
        backgroundColor: colors.tooltipBg,
        borderColor: colors.line,
        extraCssText: "border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);",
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
          itemStyle: { borderColor: colors.surface, borderWidth: 2 },
          label: { color: colors.muted, formatter: "{b}" },
          data: data.map((row, index) => ({
            name: row.name,
            value: Number(row.line_cost.toFixed(2)),
            itemStyle: { color: PALETTE[index % PALETTE.length] },
          })),
        },
      ],
    }),
    [data, colors]
  );

  if (!data.length) return null;
  return <ReactECharts option={option} style={{ height: 260 }} notMerge />;
}
