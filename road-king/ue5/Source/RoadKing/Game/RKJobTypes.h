#pragma once
#include "CoreMinimal.h"
#include "RKJobTypes.generated.h"

UENUM(BlueprintType)
enum class ERKJobStatus : uint8 { Offered, Active, Completed, Failed };

USTRUCT(BlueprintType)
struct FRKJob
{
    GENERATED_BODY()
    UPROPERTY(BlueprintReadWrite) FString Id;
    UPROPERTY(BlueprintReadWrite) FName FromCity;
    UPROPERTY(BlueprintReadWrite) FName ToCity;
    UPROPERTY(BlueprintReadWrite) TArray<FName> Stops;
    UPROPERTY(BlueprintReadWrite) FName CargoId;
    UPROPERTY(BlueprintReadWrite) FString CargoName;
    UPROPERTY(BlueprintReadWrite) FName TrailerId;
    UPROPERTY(BlueprintReadWrite) float WeightKg = 18000.f;
    UPROPERTY(BlueprintReadWrite) float DistanceKm = 0.f;
    UPROPERTY(BlueprintReadWrite) float Pay = 0.f;
    UPROPERTY(BlueprintReadWrite) float DeadlineHours = 12.f;
    UPROPERTY(BlueprintReadWrite) float HoursLeft = 12.f;
    UPROPERTY(BlueprintReadWrite) float Fragility = 0.3f;
    UPROPERTY(BlueprintReadWrite) float CargoDamagePct = 0.f;
    UPROPERTY(BlueprintReadWrite) ERKJobStatus Status = ERKJobStatus::Offered;
    UPROPERTY(BlueprintReadWrite) bool bSpecial = false;
    UPROPERTY(BlueprintReadWrite) bool bMultiStop = false;
};
