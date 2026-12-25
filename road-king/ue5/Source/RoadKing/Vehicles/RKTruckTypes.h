#pragma once
#include "CoreMinimal.h"
#include "RKTruckTypes.generated.h"

/** Static description of a truck model (mirrors the web build's TRUCKS table). */
USTRUCT(BlueprintType)
struct FRKTruckSpec
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Id;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FString Brand;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FString ModelName;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float MassKg = 8600.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float PeakPowerHp = 460.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float PeakTorqueNm = 2300.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 GearCount = 12;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float FinalDrive = 2.85f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float WheelRadiusM = 0.53f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float WheelbaseM = 3.9f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float SteerLockRad = 0.62f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float FuelTankL = 900.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float ConsumptionLPer100Km = 29.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Price = 118000.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FLinearColor DefaultPaint = FLinearColor(0.02f, 0.09f, 0.35f);
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<float> GearRatios;
};

USTRUCT(BlueprintType)
struct FRKTruckCondition
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadWrite) float Engine = 100.f;
    UPROPERTY(BlueprintReadWrite) float Tires = 100.f;
    UPROPERTY(BlueprintReadWrite) float Brakes = 100.f;
    UPROPERTY(BlueprintReadWrite) float Suspension = 100.f;
    UPROPERTY(BlueprintReadWrite) float Body = 100.f;
};

UENUM(BlueprintType)
enum class ERKTransmission : uint8 { Automatic, Manual };

USTRUCT(BlueprintType)
struct FRKTruckInput
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadWrite) float Throttle = 0.f;
    UPROPERTY(BlueprintReadWrite) float Brake = 0.f;
    UPROPERTY(BlueprintReadWrite) float Steer = 0.f;       // -1 right .. +1 left
    UPROPERTY(BlueprintReadWrite) float Clutch = 0.f;
    UPROPERTY(BlueprintReadWrite) float Retarder = 0.f;
    UPROPERTY(BlueprintReadWrite) bool bHandbrake = false;
    UPROPERTY(BlueprintReadWrite) bool bShiftUp = false;
    UPROPERTY(BlueprintReadWrite) bool bShiftDown = false;
};
