// CSP-safe ('self') Real-Time Dual-Tap Granular Pitch Shifter AudioWorklet
class MasterPitchShiftProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'semitones',
        defaultValue: 0,
        minValue: -24,
        maxValue: 24,
        automationRate: 'k-rate',
      },
    ];
  }

  constructor() {
    super();
    this.bufSize = 8192;
    this.mask = 8191;
    this.grain = 2048;
    this.bufL = new Float32Array(this.bufSize);
    this.bufR = new Float32Array(this.bufSize);
    this.writeIdx = 0;
    this.phase = 0;
  }

  readInterp(buf, idx) {
    const wrapped = ((idx % this.bufSize) + this.bufSize) % this.bufSize;
    const i0 = wrapped | 0;
    const i1 = (i0 + 1) & this.mask;
    const frac = wrapped - i0;
    return buf[i0] + (buf[i1] - buf[i0]) * frac;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !input.length || !output || !output.length) return true;

    const inL = input[0];
    const inR = input.length > 1 ? input[1] : input[0];
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : null;
    const semis = parameters.semitones[0] || 0;

    // Bit-transparent bypass when pitch shift is 0
    if (Math.abs(semis) < 0.01) {
      for (let i = 0; i < inL.length; i++) {
        this.bufL[this.writeIdx] = inL[i];
        this.bufR[this.writeIdx] = inR[i];
        this.writeIdx = (this.writeIdx + 1) & this.mask;
        outL[i] = inL[i];
        if (outR) outR[i] = inR[i];
      }
      return true;
    }

    const ratio = Math.pow(2, semis / 12);
    const phaseStep = (1 - ratio) / this.grain;

    for (let i = 0; i < inL.length; i++) {
      this.bufL[this.writeIdx] = inL[i];
      this.bufR[this.writeIdx] = inR[i];

      const p1 = ((this.phase % 1) + 1) % 1;
      const p2 = ((p1 + 0.5) % 1 + 1) % 1;
      const w1 = 1 - Math.abs(2 * p1 - 1);
      const w2 = 1 - Math.abs(2 * p2 - 1);

      const pos1 = this.writeIdx - p1 * this.grain;
      const pos2 = this.writeIdx - p2 * this.grain;

      const sL = this.readInterp(this.bufL, pos1) * w1 + this.readInterp(this.bufL, pos2) * w2;
      const sR = this.readInterp(this.bufR, pos1) * w1 + this.readInterp(this.bufR, pos2) * w2;

      outL[i] = sL;
      if (outR) outR[i] = sR;

      this.writeIdx = (this.writeIdx + 1) & this.mask;
      this.phase += phaseStep;
      if (this.phase >= 1) this.phase -= 1;
      else if (this.phase < 0) this.phase += 1;
    }
    return true;
  }
}

registerProcessor('master-pitch-shift-processor', MasterPitchShiftProcessor);
