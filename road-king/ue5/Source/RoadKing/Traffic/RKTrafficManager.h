#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "RKTrafficManager.generated.h"

class USplineComponent;

/** One AI vehicle: follows a road spline, keeps lane offset, brakes for the vehicle ahead. */
USTRUCT()
struct FRKTrafficVehicle
{
    GENERATED_BODY()
    UPROPERTY() TObjectPtr<AActor> Actor;
    UPROPERTY() TObjectPtr<USplineComponent> Route;
    UPROPERTY() float DistanceAlong = 0.f;
    UPROPERTY() float Speed = 0.f;
    UPROPERTY() float TargetSpeed = 14.f;
    UPROPERTY() float LaneOffset = 1.8f;
    UPROPERTY() bool bActive = true;
};

UCLASS()
class ROADKING_API ARKTrafficManager : public AActor
{
    GENERATED_BODY()
public:
    ARKTrafficManager();
    virtual void Tick(float DeltaSeconds) override;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Traffic") float Density = 1.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Traffic") int32 MaxVehicles = 90;
    UPROPERTY(BlueprintReadWrite, Category = "Traffic") TArray<FRKTrafficVehicle> Vehicles;

    UFUNCTION(BlueprintCallable) void SetDensity(float NewDensity);
    UFUNCTION(BlueprintCallable) void SpawnVehicles(TArray<USplineComponent*> Routes, int32 Count);
};
