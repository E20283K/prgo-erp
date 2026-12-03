import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

const inputClass =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-xs transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-xs file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"

type InputProps = React.ComponentProps<"input">

const toText = (v: InputProps["value"]) =>
  v === undefined || v === null ? "" : String(v)

/** "05" -> "5", "-007" -> "-7", "0.5" stays. */
const stripLeadingZeros = (s: string) => s.replace(/^(-?)0+(?=\d)/, "$1")

/**
 * Controlled number input that keeps the typed text locally.
 *
 * Callers usually store a number and coerce empty input to a fallback
 * (`Number(v) || 0`). Fed straight back as `value`, that turns a cleared
 * field into "0" and the next keystroke into "01". Here the field may stay
 * empty while focused, leading zeros are dropped, and the stored value is
 * shown again on blur.
 */
const NumberInput = React.forwardRef<HTMLInputElement, InputProps>(
  ({ value, onChange, onFocus, onBlur, ...props }, ref) => {
    const [text, setText] = React.useState(() => toText(value))
    const focused = React.useRef(false)

    React.useEffect(() => {
      const next = toText(value)
      setText((cur) => {
        if (!focused.current) return next
        // Mid-edit: keep what the user typed while it still means the same number.
        if (cur === "" || cur === "-") return cur
        if (next !== "" && Number(cur) === Number(next)) return cur
        return next
      })
    }, [value])

    return (
      <InputPrimitive
        ref={ref}
        type="number"
        data-slot="input"
        value={text}
        onFocus={(e) => {
          focused.current = true
          onFocus?.(e)
        }}
        onBlur={(e) => {
          focused.current = false
          setText(toText(value))
          onBlur?.(e)
        }}
        onChange={(e) => {
          const raw = e.target.value
          const clean = stripLeadingZeros(raw)
          if (clean !== raw) e.target.value = clean
          setText(clean)
          onChange?.(e)
        }}
        {...props}
      />
    )
  }
)
NumberInput.displayName = "NumberInput"

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    // `"value" in props`, not `!== undefined`: callers that store `|| undefined`
    // must not swap components (and lose focus) when the field is cleared.
    if (type === "number" && "value" in props) {
      return <NumberInput ref={ref} className={cn(inputClass, className)} {...props} />
    }
    return (
      <InputPrimitive
        ref={ref}
        type={type}
        data-slot="input"
        className={cn(inputClass, className)}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
