import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AlertTriangle } from "lucide-react";
import { DUE_DAY, getHostingDebt } from "./hosting-cycle";

/** Segundos que hay que esperar antes de poder cerrar el aviso. */
const LOCK_SECONDS = 15;
const DISMISS_KEY = "nodo-inmo:hosting-notice-dismissed";

/**
 * Último mes de hosting pago (YYYY-MM). Al cobrar una cuota, poné acá ese mes
 * y desplegá: el aviso se apaga y vuelve solo el 22 del mes siguiente.
 */
const HOSTING_PAID_UNTIL = "2026-12";

export function HostingNotice() {
  const debt = getHostingDebt(new Date(), HOSTING_PAID_UNTIL);
  // La clave incluye el vencimiento para que cada cuota vuelva a mostrar el aviso.
  const dismissKey = `${DISMISS_KEY}:${debt?.dueDate.getTime()}`;
  const [open, setOpen] = useState(
    () => debt !== null && sessionStorage.getItem(dismissKey) !== "1",
  );
  const [secondsLeft, setSecondsLeft] = useState(LOCK_SECONDS);

  useEffect(() => {
    if (!open || secondsLeft <= 0) return;
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [open, secondsLeft]);

  if (debt === null) return null;
  const { daysLeft, dueDate } = debt;

  const canClose = secondsLeft <= 0;
  const close = () => {
    if (!canClose) return;
    sessionStorage.setItem(dismissKey, "1");
    setOpen(false);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-red-950/40 backdrop-blur-lg data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          onEscapeKeyDown={(e) => !canClose && e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed left-1/2 top-1/2 z-[101] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border-2 border-red-600 bg-[var(--color-card)] shadow-2xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div className="flex items-center gap-3 bg-red-600 px-8 py-4 text-white">
            <AlertTriangle className="h-7 w-7 animate-pulse" />
            <span className="text-sm font-bold uppercase tracking-widest">Aviso importante</span>
          </div>

          <div className="flex flex-col items-center gap-6 px-8 py-8 text-center">
            <DialogPrimitive.Title className="text-3xl font-extrabold leading-tight text-red-600 sm:text-4xl">
              Se venció tu servicio de hosting
            </DialogPrimitive.Title>

            <div className="mx-auto flex w-fit flex-col items-center rounded-xl border-2 border-red-200 bg-red-50 px-10 py-5">
              {daysLeft > 0 ? (
                <>
                  <span className="text-6xl font-black leading-none text-red-600">{daysLeft}</span>
                  <span className="mt-1 text-sm font-semibold uppercase tracking-wide text-red-700">
                    {daysLeft === 1 ? "día restante" : "días restantes"}
                  </span>
                </>
              ) : (
                <span className="text-2xl font-black uppercase text-red-600">Plazo agotado</span>
              )}
            </div>

            <DialogPrimitive.Description className="text-base text-[var(--color-foreground)]">
              {daysLeft > 0
                ? `Te quedan ${daysLeft} ${daysLeft === 1 ? "día" : "días"} para renovarlo. `
                : "El plazo para renovarlo terminó. "}
              El pago vence el {DUE_DAY} de cada mes y está impago el del{" "}
              {dueDate.toLocaleDateString("es-AR")}.{" "}
              <strong>Si no se renueva, el servicio se da de baja</strong> y vas a perder el acceso
              al sistema.
            </DialogPrimitive.Description>

            <button
              type="button"
              onClick={close}
              disabled={!canClose}
              className="w-full rounded-lg bg-red-600 px-6 py-3 text-base font-semibold text-white transition-colors enabled:hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {canClose ? "Entendido" : `Podrás cerrar este aviso en ${secondsLeft}s`}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
