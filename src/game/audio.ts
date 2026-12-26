export class OceanAudio {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private surf: AudioBufferSourceNode | null = null
  enabled = true

  setEnabled(enabled: boolean) {
    this.enabled = enabled
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? 0.22 : 0, this.ctx.currentTime, 0.04)
    }
  }

  async unlock() {
    if (!this.ctx) {
      const ctx = new AudioContext()
      const master = ctx.createGain()
      master.gain.value = this.enabled ? 0.22 : 0
      master.connect(ctx.destination)
      this.ctx = ctx
      this.master = master
      this.startSurf()
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume()
  }

  paddle() {
    this.blip(180, 0.05, 0.08, 'triangle')
  }

  whoosh() {
    this.sweep(240, 90, 0.28, 0.12)
  }

  carve() {
    this.noiseBurst(0.12, 0.05, 1400)
  }

  crash() {
    this.noiseBurst(0.45, 0.16, 500)
    this.sweep(140, 40, 0.4, 0.1)
  }

  chime() {
    this.blip(520, 0.12, 0.08, 'sine')
    this.blip(780, 0.16, 0.05, 'sine')
  }

  dispose() {
    this.surf?.stop()
    void this.ctx?.close()
    this.ctx = null
    this.master = null
    this.surf = null
  }

  private startSurf() {
    if (!this.ctx || !this.master) return
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1
      last = (last + 0.02 * white) / 1.02
      data[i] = last * 3.2
    }
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 680
    const gain = this.ctx.createGain()
    gain.gain.value = 0.42
    const lfo = this.ctx.createOscillator()
    const lfoGain = this.ctx.createGain()
    lfo.frequency.value = 0.08
    lfoGain.gain.value = 0.16
    lfo.connect(lfoGain)
    lfoGain.connect(gain.gain)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start()
    lfo.start()
    this.surf = src
  }

  private blip(freq: number, dur: number, gainValue: number, type: OscillatorType) {
    if (!this.ctx || !this.master || !this.enabled) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    gain.gain.value = gainValue
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start()
    osc.stop(this.ctx.currentTime + dur)
  }

  private sweep(from: number, to: number, dur: number, gainValue: number) {
    if (!this.ctx || !this.master || !this.enabled) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(from, this.ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(to, this.ctx.currentTime + dur)
    gain.gain.value = gainValue
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start()
    osc.stop(this.ctx.currentTime + dur)
  }

  private noiseBurst(dur: number, gainValue: number, cutoff: number) {
    if (!this.ctx || !this.master || !this.enabled) return
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = cutoff
    const gain = this.ctx.createGain()
    gain.gain.value = gainValue
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start()
  }
}
