"use client";

import { useTransition } from "react";
import { addBox, removeBox } from "./actions";

type Box = { id: string; label: string };

export default function BoxManager({ boxes }: { boxes: Box[] }) {
  const [isPending, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {boxes.map((box) => (
          <li
            key={box.id}
            className="flex items-center justify-between rounded border border-zinc-200 px-3 py-2 dark:border-zinc-800"
          >
            <span>{box.label}</span>
            <button
              type="button"
              disabled={isPending}
              onClick={() => startTransition(() => removeBox(box.id))}
              className="text-sm text-red-600 underline disabled:opacity-50"
            >
              Remove
            </button>
          </li>
        ))}
        {boxes.length === 0 ? (
          <li className="text-sm text-zinc-500">
            No household members added yet.
          </li>
        ) : null}
      </ul>
      <button
        type="button"
        disabled={isPending}
        onClick={() => startTransition(() => addBox())}
        className="self-start rounded border border-zinc-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50 dark:border-zinc-700"
      >
        + Add household member
      </button>
    </div>
  );
}
