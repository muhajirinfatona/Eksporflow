// Ganti dengan alamat server Render-mu setelah dibuat (langkah 3).
const BACKEND = "https://GANTI-DENGAN-URL-RENDER.onrender.com";

export const onRequest = async (context: { request: Request }) => {
    const url = new URL(context.request.url);

    if (BACKEND.includes("GANTI-DENGAN")) {
        return new Response("Server belum dihubungkan.", { status: 503 });
    }

    const target = new URL(url.pathname + url.search, BACKEND);
    const proxied = new Request(target.toString(), context.request);
    proxied.headers.set("x-forwarded-host", url.host);
    proxied.headers.set("x-forwarded-proto", "https");
    return fetch(proxied);
};