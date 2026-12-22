import { brand } from "@/lib/brand";

export default function SourcePage() {
  const sourceUrl = process.env.SOURCE_REPO_URL?.trim() || brand.sourceRepoUrl;
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-12 text-foreground/80">
      <p className="font-mono text-xs tracking-[0.2em] text-primary">SOURCE</p>
      <h1 className="text-3xl font-medium text-foreground">This shop is original software</h1>
      <p>
        This is a friends-and-family test copy of Live Color 3D, by STLWKR, written for William Steele’s home print business.
        The painter, quote, direct-pay checkout, order store, and shop desk come from the public Live Color 3D source.
        It is not a fork of CthulHue and it does not include CthulHue’s source.
      </p>
      <p>
        The idea — paint a mesh with filament colors, then hand Bambu Studio a 3MF — comes from that kind of tool.
        The per-triangle <code className="font-mono text-primary">paint_color</code> values follow the public
        TriangleSelector encoding used by Bambu Studio and PrusaSlicer: slot 1 is <code className="font-mono">4</code>,
        slot 2 is <code className="font-mono">8</code>, and later slots use the escape nibble. That encoding was
        reimplemented here. No CthulHue file was copied.
      </p>
      <p>
        Libraries: three.js, three-mesh-bvh, and JSZip, all MIT. Bambu Lab, the H3C, and PLA color names are their
        owners’ trademarks. STLWKR is not affiliated with Bambu Lab or Labcraft Studio.
      </p>
      <p>
        The shop’s own source is MIT in <code className="font-mono">LICENSE</code>. The Bambu measured-mix table is AGPL-3.0, so this
        networked family copy stays public. Read the source at{" "}
        <a className="text-primary underline" href={sourceUrl}>
          {sourceUrl}
        </a>
        . The original shop is{" "}
        <a className="text-primary underline" href="https://github.com/aow777/live-color-3d">
          https://github.com/aow777/live-color-3d
        </a>
        . Set <code className="font-mono">SOURCE_REPO_URL</code> to point the family-copy link somewhere else.
      </p>
    </main>
  );
}
