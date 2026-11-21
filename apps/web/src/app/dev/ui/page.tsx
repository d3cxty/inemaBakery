"use client";

import { useState } from "react";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { Icon } from "../../../components/icons";
import {
  BottomSheet, DateNav, EmptyState, ErrorState, FilterChips, Money, Qty, QtyStepper,
  SearchField, SegmentedControl, Skeleton, StatTile, StatusBadge, Toast, UnitPicker, useDisclosure
} from "../../../components/ui";

export default function UiKitchenSinkPage() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [segment, setSegment] = useState("Day");
  const [unit, setUnit] = useState("g");
  const [quantity, setQuantity] = useState(2);
  const sheet = useDisclosure();
  return <section><PageHeader title="UI kitchen sink" /><div className="grid gap-6 p-4 md:max-w-4xl md:p-6">
    <div className="grid grid-cols-2 gap-3"><StatTile label="Revenue" value={<Money value="127500" />} /><StatTile label="Profit" value={<Money value="61165" />} accent /></div>
    <div className="grid gap-3"><SearchField value={search} onChange={setSearch} /><FilterChips options={["All", "Low", "Missing"]} value={filter} onChange={setFilter} /></div>
    <SegmentedControl options={["Day", "Week", "Month"]} value={segment} onChange={setSegment} />
    <DateNav value="Sat 21 Nov" onChange={() => undefined} />
    <div className="flex flex-wrap items-center gap-3"><StatusBadge status="ok" label="Enough stock" /><StatusBadge status="low" label="Low" /><StatusBadge status="missing" label="Price missing" /><Qty value="50000" unit="g" /><UnitPicker value={unit} onChange={setUnit} /><QtyStepper value={quantity} onChange={setQuantity} /></div>
    <button className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-leaf px-4 text-surface" onClick={sheet.onOpen}><Icon name="add" />Open sheet</button>
    <div className="grid gap-3"><Skeleton className="h-12" /><EmptyState message="No ingredients yet. Add your first ingredient." /><ErrorState message="The preview could not load. Try again." /></div>
    <button className="min-h-12 rounded-xl border border-mist px-4" onClick={() => undefined}>Show toast</button>
  </div><StickyActionBar><div className="flex items-center justify-between"><span>6 changed</span><button className="min-h-12 rounded-xl bg-leaf px-4 text-surface">Save all</button></div></StickyActionBar><BottomSheet open={sheet.open} title="Example sheet" onClose={sheet.onClose}><p>One task per sheet.</p></BottomSheet><Toast message="Saved" /></section>;
}
