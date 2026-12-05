// Keep the legacy public URL without substituting unverified uploads or private
// originals. Public components use their existing bundled media.
export function GET() {
  return new Response(null, { status: 404, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
