import React from "react";
import { Composition } from "remotion";
import { IPhoneTimeline } from "./IPhoneTimeline";
import { DURATION, FPS, HEIGHT, WIDTH } from "./timing";

export const RemotionRoot: React.FC = () => (
  <Composition
    id="IPhoneTimeline"
    component={IPhoneTimeline}
    durationInFrames={DURATION}
    fps={FPS}
    width={WIDTH}
    height={HEIGHT}
  />
);
