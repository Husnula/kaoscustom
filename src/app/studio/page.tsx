import BuyerChrome from "@/components/BuyerChrome";
import Studio from "@/components/Studio";

export default function StudioPage() {
  return (
    <BuyerChrome>
      <h1 className="mb-1 text-3xl font-black">Studio Desain</h1>
      <p className="mb-4 text-slate-500">Draft tersimpan di perangkat ini. Garis posisi mengikuti preset yang dipilih.</p>
      <Studio mode="buyer" />
    </BuyerChrome>
  );
}
