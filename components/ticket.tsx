"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function Print() {
  return <button onClick={() => window.print()}>Print / Save PDF</button>;
}
export function Scanner({ eventId }: { eventId: string }) {
  const [msg, set] = useState("");
  const router = useRouter();
  async function scan(file: File) {
    set("Checking ticket…");
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1500 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = bmp.width * scale;
      canvas.height = bmp.height * scale;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      const jsQR = (await import("jsqr")).default;
      const data = jsQR(
        ctx.getImageData(0, 0, canvas.width, canvas.height).data,
        canvas.width,
        canvas.height,
      )?.data;
      if (!data || !/^seatbook:[a-f0-9-]{36}$/.test(data))
        return set("No ticket detected. Try a clearer photo.");
      const response = await fetch(
        "/api/organizer/bookings/" + data.slice(9) + "/checkin",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ checkedIn: true, eventId }),
        },
      );
      set(
        response.ok
          ? "Checked in successfully"
          : "Invalid, already used or wrong event",
      );
      router.refresh();
    } catch {
      set("Could not check this ticket. Try again.");
    }
  }
  return (
    <div className="my-5">
      <label className="cursor-pointer rounded-xl bg-[#caf292] px-4 py-2 text-black">
        Scan ticket photo
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          disabled={msg === "Checking ticket…"}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void scan(f);
            e.target.value = "";
          }}
        />
      </label>
      <p role="status" className="mt-3">
        {msg}
      </p>
    </div>
  );
}
