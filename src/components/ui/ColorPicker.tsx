import { useState } from "react";
import { motion } from "framer-motion";
import { useStore } from "../../store/useStore";
import { Palette } from "lucide-react";
import { PRESET_COLORS } from "../../types";

export function ColorPicker() {
  const shirtColor = useStore((s) => s.shirtColor);
  const setShirtColor = useStore((s) => s.setShirtColor);
  const [isOpen, setIsOpen] = useState(true);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Palette size={16} className="text-black/60" />
          <span className="text-sm font-medium">Color de la prenda</span>
        </div>
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="text-xs text-accent hover:text-accent-dark font-medium"
        >
          {isOpen ? "Menos" : "Más"}
        </button>
      </div>

      <div className="flex items-center gap-3">
        <label className="relative inline-flex cursor-pointer items-center gap-2 rounded-xl border border-surface-border bg-white p-1.5 pr-3 transition-colors hover:border-accent focus-within:ring-2 focus-within:ring-accent">
          <input
            type="color"
            aria-label="Cambiar color de la prenda"
            value={shirtColor}
            onChange={(e) => setShirtColor(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
          <div
            className="w-8 h-8 rounded-lg border border-black/10"
            style={{ backgroundColor: shirtColor }}
          />
          <span className="text-xs font-semibold tracking-wide text-accent-dark">CAMBIAR</span>
        </label>
        <span className="text-xs font-mono text-black/50 uppercase">
          {shirtColor}
        </span>
      </div>

      {isOpen && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="flex flex-wrap gap-2"
        >
          {PRESET_COLORS.map((color) => (
            <motion.button
              key={color}
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setShirtColor(color)}
              className={`
                w-7 h-7 rounded-lg transition-all duration-150
                ${
                  shirtColor === color.toLowerCase()
                    ? "ring-2 ring-offset-1 ring-accent scale-110"
                    : "ring-1 ring-black/10"
                }
              `}
              style={{ backgroundColor: color }}
              title={color}
            />
          ))}
        </motion.div>
      )}
    </div>
  );
}
