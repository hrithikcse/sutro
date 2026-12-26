// Models sometimes write math as LaTeX even when told not to. Turns the simple cases into plain text.
// Only touches $...$ with math inside, so "$5 and $10" stays as it is.
export const plainMath = (text) =>
  text.replace(/\$\$?([^$\n]{1,120}?)\$\$?/g, (whole, inner) =>
    /[\\^_()=]/.test(inner) || /^[a-zA-Z]$/.test(inner)
      ? inner.replace(/\\(?:text|mathrm)\{([^}]*)\}/g, "$1").replace(/\\(?:cdot|times)\s*/g, "× ").replace(/\\(log|ln|min|max|Theta|Omega)\b/g, "$1").replace(/\^\{([^}]*)\}/g, "^$1")
      : whole);
