import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/nav";
import { List, PageHeader, Section } from "@/components/ui";
import { AREAS } from "@/lib/areas";

export const metadata: Metadata = { title: "Mais" };

export default function MorePage() {
  return (
    <>
      <PageHeader title="Mais" />
      {AREAS.map(({ title, items }) => (
        <Section key={title} title={title}>
          <List>
            {items.map(({ href, label, icon, hint }) => (
              <li key={href}>
                <Link href={href} className="flex min-h-15 items-center gap-4 py-2">
                  <span className="text-accent"><Icon path={icon} /></span>
                  <span><span className="block">{label}</span><span className="block text-sm text-soft">{hint}</span></span>
                </Link>
              </li>
            ))}
          </List>
        </Section>
      ))}
    </>
  );
}
