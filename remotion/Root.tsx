import React from "react";
import { Composition, getInputProps } from "remotion";
import { registry } from "./generated/registry";

const FPS = 30;

type BrollProps = { componentId: string };

const BrollLoader: React.FC<BrollProps> = ({ componentId }) => {
  const entry = registry[componentId];
  if (!entry) {
    throw new Error(`Unknown generated component: ${componentId}`);
  }
  const Comp = entry.component;
  return <Comp />;
};

export const Root: React.FC = () => {
  const input = getInputProps() as Partial<BrollProps>;
  const componentId = input.componentId ?? Object.keys(registry)[0] ?? "";
  const durationSec = registry[componentId]?.durationSec ?? 6;

  return (
    <>
      <Composition
        id="Broll"
        component={BrollLoader}
        durationInFrames={Math.max(1, Math.round(durationSec * FPS))}
        fps={FPS}
        width={1080}
        height={1920}
        defaultProps={{ componentId }}
      />
    </>
  );
};
