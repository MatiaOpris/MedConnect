export function PageHeader({ title, description }: { title: string; description: string }) {
  return (
    <header className="space-y-2">
      <h1 className="break-words text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{title}</h1>
      <p className="text-muted-foreground">{description}</p>
    </header>
  );
}
