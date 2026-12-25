#pragma once
#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "RKHudWidget.generated.h"

class ARKTruckPawn;

/** UMG HUD: speed, RPM, gear, fuel, limit, job progress, damage warnings. */
UCLASS()
class ROADKING_API URKHudWidget : public UUserWidget
{
    GENERATED_BODY()
public:
    UPROPERTY(BlueprintReadOnly, Category = "HUD") float SpeedKmh = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "HUD") float Rpm = 600.f;
    UPROPERTY(BlueprintReadOnly, Category = "HUD") int32 Gear = 1;
    UPROPERTY(BlueprintReadOnly, Category = "HUD") float FuelPct = 1.f;
    UPROPERTY(BlueprintReadOnly, Category = "HUD") float AirPressure = 8.5f;
    UPROPERTY(BlueprintReadOnly, Category = "HUD") float SpeedLimit = 100.f;
    UPROPERTY(BlueprintReadOnly, Category = "HUD") float DistanceToTargetM = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "HUD") FString RouteText;

    UFUNCTION(BlueprintCallable, Category = "HUD") void RefreshFromTruck(ARKTruckPawn* Truck);
};
