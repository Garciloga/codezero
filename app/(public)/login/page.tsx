import LoginForm from "./login-form";

type LoginSearchParams = Record<string, string | string[] | undefined>;

// Resolve the request parameters before rendering the interactive form. A tiny
// Suspense placeholder here moved the public footer when the form streamed in.
export default async function Login({ searchParams }: { searchParams: Promise<LoginSearchParams> }) {
  const values = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) value.forEach(item => query.append(key, item));
    else if (value !== undefined) query.append(key, value);
  }
  return <LoginForm queryString={query.toString()} />;
}
