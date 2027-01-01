import { AnimatePresence, motion } from "motion/react";

/** Text that dissolves into its replacement instead of snapping. */
export function Swap({ children }: { children: string }) {
  return (
    <span className="lg-swap">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={children}
          initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
