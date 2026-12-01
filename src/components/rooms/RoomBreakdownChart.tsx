interface RoomBreakdownDatum {
  name: string;
  members: number;
}

const COLORS = ["#22d3ee", "#a855f7", "#f59e0b", "#10b981", "#f43f5e"];
const CHART_WIDTH = 320;
const CHART_HEIGHT = 192;
const PLOT_LEFT = 30;
const PLOT_TOP = 8;
const PLOT_WIDTH = 282;
const PLOT_HEIGHT = 145;

export default function RoomBreakdownChart({
  data,
}: {
  data: RoomBreakdownDatum[];
}) {
  const maximum = Math.max(1, ...data.map((entry) => entry.members));
  const tickCount = Math.min(maximum, 4);
  const slotWidth = PLOT_WIDTH / Math.max(data.length, 1);
  const barWidth = slotWidth * 0.56;

  return (
    <div className="h-48 w-full md:w-72">
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        className="h-full w-full"
        role="img"
        aria-label={`Room breakdown: ${data.map((entry) => `${entry.name} ${entry.members}`).join(", ")}`}
      >
        {Array.from({ length: tickCount + 1 }, (_, index) => {
          const value = Math.round((maximum / tickCount) * index);
          const y = PLOT_TOP + PLOT_HEIGHT -
            (value / maximum) * PLOT_HEIGHT;
          return (
            <g key={index}>
              <line
                x1={PLOT_LEFT}
                x2={PLOT_LEFT + PLOT_WIDTH}
                y1={y}
                y2={y}
                stroke="rgba(255,255,255,0.07)"
                strokeDasharray="3 3"
              />
              <text
                x={PLOT_LEFT - 7}
                y={y + 3}
                textAnchor="end"
                fill="rgba(255,255,255,0.4)"
                fontSize="9"
              >
                {value}
              </text>
            </g>
          );
        })}
        {data.map((entry, index) => {
          const height = (entry.members / maximum) * PLOT_HEIGHT;
          const x = PLOT_LEFT + slotWidth * index +
            (slotWidth - barWidth) / 2;
          const y = PLOT_TOP + PLOT_HEIGHT - height;
          return (
            <g key={entry.name}>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={height}
                rx="5"
                fill={COLORS[index % COLORS.length]}
                fillOpacity="0.85"
              >
                <title>{`${entry.name}: ${entry.members}`}</title>
              </rect>
              <text
                x={x + barWidth / 2}
                y={PLOT_TOP + PLOT_HEIGHT + 17}
                textAnchor="middle"
                fill="rgba(255,255,255,0.4)"
                fontSize="9"
              >
                {entry.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
