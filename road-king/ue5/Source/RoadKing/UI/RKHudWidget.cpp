#include "RKHudWidget.h"
#include "Vehicles/RKTruckPawn.h"

void URKHudWidget::RefreshFromTruck(ARKTruckPawn* Truck)
{
    if (!Truck) return;
    SpeedKmh = Truck->GetSpeedKmh();
    Rpm = Truck->EngineRpm;
    Gear = Truck->Gear;
    FuelPct = Truck->Spec.FuelTankL > 0.f ? Truck->FuelL / Truck->Spec.FuelTankL : 0.f;
    AirPressure = Truck->AirPressureBar;
}
