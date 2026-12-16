import BuyerChrome from "@/components/BuyerChrome";
import Studio from "@/components/Studio";

export default function StudioPage() {
  return (
    <BuyerChrome>
      <h1 className="mb-1 text-3xl font-black tracking-tight">Studio Desain</h1>
      <p className="mb-4 text-slate-600">Preview mengikuti setiap perubahan. Selesaikan desain lalu masukkan ke keranjang untuk menyimpannya.</p>
      <Studio mode="buyer" />
    </BuyerChrome>
  );
}
