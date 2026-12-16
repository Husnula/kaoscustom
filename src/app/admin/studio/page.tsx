import Studio from "@/components/Studio";

export default function AdminStudio() {
  return (
    <div>
      <h1 className="mb-1 text-3xl font-black">Studio Admin</h1>
      <p className="mb-4 text-slate-500">Untuk menunjukkan preview ke pelanggan yang datang ke toko dan membuat pesanan atas namanya.</p>
      <Studio mode="admin" />
    </div>
  );
}
