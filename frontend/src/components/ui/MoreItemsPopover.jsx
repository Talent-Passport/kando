import { useEffect, useState } from "react";
import Popover from "@mui/material/Popover";
import "./MoreItemsPopover.css";

// "Ver mais (+N)" button that shows the rest of a long list in a panel
// floating over the page, so opening it never moves or resizes the layout.
// Props:
// - count (number): how many items the panel holds
// - title (string): name of the list, shown at the top of the panel
// - className (string, optional): extra class for the button
// - children: the items themselves, already rendered
export default function MoreItemsPopover({
  count,
  title,
  className = "",
  children,
}) {
  const [anchorEl, setAnchorEl] = useState(null);
  const isOpen = Boolean(anchorEl);

  // The panel doesn't follow the button, so scrolling the page dismisses it.
  // (Scrolling inside the panel doesn't reach the window.)
  useEffect(() => {
    if (!isOpen) return undefined;

    const close = () => setAnchorEl(null);
    window.addEventListener("scroll", close, { passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [isOpen]);

  return (
    <>
      <button
        type="button"
        className={`more-items__button ${className}`}
        aria-label={`Ver mais (+${count}) em ${title}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={(event) => setAnchorEl(event.currentTarget)}
      >
        Ver mais (+{count})
      </button>

      <Popover
        open={isOpen}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        // Locking the scroll hides the page's scrollbar, which shifts fixed
        // elements such as the bug-report button.
        disableScrollLock
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        transformOrigin={{ vertical: "top", horizontal: "center" }}
        slotProps={{
          paper: {
            className: "more-items__panel",
            role: "dialog",
            "aria-label": title,
          },
        }}
      >
        {/* The count tells these are the remaining items, since the panel may
            open on top of the ones already listed. */}
        <p className="more-items__title">
          {title} (+{count})
        </p>
        <div className="more-items__list">{children}</div>
      </Popover>
    </>
  );
}
