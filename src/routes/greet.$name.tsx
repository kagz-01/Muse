import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/greet/$name")({
  component: GreetPage,
  head: ({ params }) => ({
    meta: [{ title: `Hello ${params.name} | Muse` }],
  }),
});

function GreetPage() {
  const { name } = Route.useParams();
  return <div>Hello {name}</div>;
}
