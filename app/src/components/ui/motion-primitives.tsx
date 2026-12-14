import React from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

export const UI_EASE_OUT = [0.23, 1, 0.32, 1] as const;

export const MotionStagger: React.FC<
  HTMLMotionProps<"div"> & { staggerChildren?: number; delayChildren?: number }
> = ({ children, className, staggerChildren = 0.055, delayChildren = 0.02, ...props }) => {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={reduced ? false : "hidden"}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: reduced
            ? { duration: 0 }
            : { staggerChildren, delayChildren },
        },
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
};

export const MotionStaggerItem: React.FC<HTMLMotionProps<"div">> = ({
  children,
  className,
  ...props
}) => {
  const reduced = useReducedMotion();

  return (
    <motion.div
      variants={
        reduced
          ? undefined
          : {
              hidden: { opacity: 0, y: 12 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.36, ease: UI_EASE_OUT },
              },
            }
      }
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
};

export const MotionCard: React.FC<
  HTMLMotionProps<"div"> & { delay?: number; hoverLift?: boolean }
> = ({ children, className, delay = 0, hoverLift = false, ...props }) => {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduced ? { duration: 0 } : { duration: 0.38, delay, ease: UI_EASE_OUT }
      }
      whileHover={
        hoverLift && !reduced
          ? { y: -2, transition: { duration: 0.18, ease: UI_EASE_OUT } }
          : undefined
      }
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
};

export const PageFadeIn: React.FC<HTMLMotionProps<"div">> = ({
  children,
  className,
  ...props
}) => {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0 } : { duration: 0.28, ease: UI_EASE_OUT }}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  );
};
