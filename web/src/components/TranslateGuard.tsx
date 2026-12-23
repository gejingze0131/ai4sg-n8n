"use client";

// A browser's page translation (Chrome, Edge) moves every text into <font> elements behind React's back. When React then removes
// or inserts next to such a text, the DOM throws and the page breaks. This makes those two calls tolerate a moved node.
// (Text that changes in place is not seen by the translated page: give such an element a key, as Pagination does.)
if (typeof Node === "function" && Node.prototype && !(Node.prototype as { __moved?: boolean }).__moved) {
  (Node.prototype as { __moved?: boolean }).__moved = true;
  const remove = Node.prototype.removeChild, insert = Node.prototype.insertBefore;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child.parentNode !== this) { child.parentNode?.removeChild(child); return child; }
    return remove.call(this, child) as T;
  };
  Node.prototype.insertBefore = function <T extends Node>(node: T, before: Node | null): T {
    if (before && before.parentNode !== this) return this.appendChild(node);
    return insert.call(this, node, before) as T;
  };
}

export const TranslateGuard = () => null;
