import BuyerChrome from "@/components/BuyerChrome";
import Studio from "@/components/Studio";

export default function StudioPage() {
  return (
    <BuyerChrome>
      <h1 className="mb-1 text-2xl font-black sm:text-3xl tracking-tight">Studio Desain</h1>
      <p className="mb-4 text-[15px] text-slate-600 sm:text-base">Preview mengikuti setiap perubahan. Selesaikan desain lalu masukkan ke keranjang untuk menyimpannya.</p>
      <Studio mode="buyer" />
    </BuyerChrome>
  );
}
