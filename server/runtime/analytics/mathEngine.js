/**
 * Analytics Math Engine
 * Calculates virtual tags (KPIs, Flow Estimation, Efficiency) purely using math
 * and existing physical tag values.
 */

class MathEngine {
    constructor() {}

    /**
     * Main computation loop for an asset
     * @param {Object} assetConfig - The analytics configuration for the asset
     * @param {Object} liveValues - Current values of all tags in the system
     * @returns {Object} - Key-value pair of computed virtual tags
     */
    compute(assetConfig, liveValues) {
        if (!assetConfig || !assetConfig.enabled) return {};

        const results = {};
        const { specs, tagMap } = assetConfig;

        if (assetConfig.assetType === 'centrifugal_pump') {
            // Get live values from mapped physical tags (default to null if no tag mapped or no value yet)
            const liveCurrent = tagMap.current ? (liveValues[tagMap.current] || null) : null;
            const liveFlow = tagMap.flow ? (liveValues[tagMap.flow] || null) : null;
            const liveDischarge = tagMap.discharge_pressure ? (liveValues[tagMap.discharge_pressure] || null) : null;
            const liveSuction = tagMap.suction_pressure ? (liveValues[tagMap.suction_pressure] || null) : null;
            const livePower = tagMap.power ? (liveValues[tagMap.power] || null) : null;
            
            // --- SCENARIO 1: We only have Current (Amps) ---
            if (liveCurrent !== null && livePower === null && liveFlow === null) {
                // Estimate Power (kW) = V * I * PF (Assuming 230V and 0.85 PF for a 1-phase pump)
                const voltage = 230;
                const powerFactor = 0.85;
                const estimatedPower_kW = (voltage * liveCurrent * powerFactor) / 1000;
                results['power'] = estimatedPower_kW;

                // Load Factor = live power / rated power
                if (specs.ratedPower_kW > 0) {
                    const loadFactor = (estimatedPower_kW / specs.ratedPower_kW) * 100;
                    results['load_factor'] = Math.min(loadFactor, 120); // Cap at 120%
                }

                // Estimate Flow using the pump curve (if provided)
                if (specs.curve && specs.curve.length >= 2) {
                    // For a centrifugal pump, power increases as flow increases.
                    // A simple approximation is linear estimation between min and max load.
                    // A more advanced version would use polynomial regression on the H-Q-P curve.
                    // We will implement a basic interpolation here.
                    const estimatedFlow = this.estimateFlowFromPower(estimatedPower_kW, specs);
                    if (estimatedFlow !== null) {
                        results['flow'] = estimatedFlow;
                        
                        // Estimate Head from the curve using the estimated flow
                        results['head'] = this.interpolateHeadFromFlow(estimatedFlow, specs.curve);
                    }
                }
            }

            // --- SCENARIO 2: We have Flow and Pressure (True Efficiency) ---
            if (liveFlow !== null && liveDischarge !== null && liveSuction !== null) {
                // TDH (Total Dynamic Head) = Discharge - Suction (simplified, ignoring velocity head and elevation for now)
                // Assuming pressure is in Bar, converting to meters of head (1 Bar ~ 10.197m)
                const dischargeHead = liveDischarge * 10.197;
                const suctionHead = liveSuction * 10.197;
                const tdh = dischargeHead - suctionHead;
                results['tdh'] = tdh;

                // Hydraulic Power (kW) = (Flow(m3/h) * TDH(m) * Specific Gravity) / 367
                const hydraulicPower = (liveFlow * tdh * 1.0) / 367;
                results['hydraulic_power'] = hydraulicPower;

                // Efficiency = Hydraulic Power / Electrical Power
                const actualPower = livePower || (results['power'] || null);
                if (actualPower && actualPower > 0) {
                    const efficiency = (hydraulicPower / actualPower) * 100;
                    results['efficiency'] = Math.max(0, Math.min(efficiency, 100));
                }
            }
        }

        return results;
    }

    /**
     * Interpolates Head given Flow using the provided pump curve points
     */
    interpolateHeadFromFlow(flow, curvePoints) {
        if (!curvePoints || curvePoints.length === 0) return null;
        
        // Sort points by flow
        const sorted = [...curvePoints].sort((a, b) => a.flow - b.flow);
        
        // If flow is below the lowest point, return highest head (shutoff)
        if (flow <= sorted[0].flow) return sorted[0].head;
        // If flow is above the highest point, return lowest head
        if (flow >= sorted[sorted.length - 1].flow) return sorted[sorted.length - 1].head;

        // Linear interpolation
        for (let i = 0; i < sorted.length - 1; i++) {
            if (flow >= sorted[i].flow && flow <= sorted[i+1].flow) {
                const x0 = sorted[i].flow;
                const y0 = sorted[i].head;
                const x1 = sorted[i+1].flow;
                const y1 = sorted[i+1].head;
                
                return y0 + ((flow - x0) * (y1 - y0) / (x1 - x0));
            }
        }
        return null;
    }

    /**
     * Basic estimation of flow based on power consumption
     */
    estimateFlowFromPower(power_kW, specs) {
        // Very simplified for the demo: Assuming linear relationship between 30% power (shutoff) and 100% power (max flow)
        if (power_kW <= 0) return 0;
        
        const minPower = specs.ratedPower_kW * 0.3; // Approx power at shutoff
        if (power_kW <= minPower) return 0;

        const maxFlow = (specs.curve && specs.curve.length > 0) 
            ? Math.max(...specs.curve.map(p => p.flow)) 
            : specs.ratedFlow_m3h;

        const ratio = (power_kW - minPower) / (specs.ratedPower_kW - minPower);
        return Math.max(0, Math.min(ratio * maxFlow, maxFlow * 1.2)); // Cap at 120% max flow
    }
}

module.exports = new MathEngine();
