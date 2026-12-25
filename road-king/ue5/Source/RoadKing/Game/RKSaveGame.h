#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "RKJobTypes.h"
#include "RKSaveGame.generated.h"

USTRUCT(BlueprintType)
struct FRKTruckRecord
{
    GENERATED_BODY()
    UPROPERTY() FString Uid;
    UPROPERTY() FName SpecId;
    UPROPERTY() FLinearColor Paint = FLinearColor(0.02f, 0.09f, 0.35f);
    UPROPERTY() float FuelL = 900.f;
    UPROPERTY() float OdometerM = 0.f;
    UPROPERTY() TArray<float> Condition = {100.f, 100.f, 100.f, 100.f, 100.f};
    UPROPERTY() TArray<int32> Upgrades = {0, 0, 0, 0};
};

USTRUCT(BlueprintType)
struct FRKDriverRecord
{
    GENERATED_BODY()
    UPROPERTY() FString Name;
    UPROPERTY() float SalaryPerDay = 140.f;
    UPROPERTY() float Skill = 1.5f;
};

UCLASS()
class ROADKING_API URKSaveGame : public USaveGame
{
    GENERATED_BODY()
public:
    UPROPERTY() int32 SaveVersion = 1;
    UPROPERTY() float Money = 12500.f;
    UPROPERTY() float Xp = 0.f;
    UPROPERTY() int32 Level = 1;
    UPROPERTY() float Reputation = 50.f;
    UPROPERTY() int32 Day = 1;
    UPROPERTY() float Hour = 8.f;
    UPROPERTY() TArray<FRKTruckRecord> Trucks;
    UPROPERTY() int32 CurrentTruck = 0;
    UPROPERTY() TArray<FName> OwnedTrailers;
    UPROPERTY() TArray<FName> Garages;
    UPROPERTY() TArray<FRKDriverRecord> Drivers;
    UPROPERTY() TArray<FName> DiscoveredCities;
    UPROPERTY() bool bHasActiveJob = false;
    UPROPERTY() FRKJob ActiveJob;
    UPROPERTY() float LoanAmount = 0.f;
    UPROPERTY() int32 LoanDaysLeft = 0;
    UPROPERTY() float TotalKm = 0.f;
    UPROPERTY() int32 CompletedJobs = 0;
    UPROPERTY() float TotalRevenue = 0.f;
    UPROPERTY() FString Weather = TEXT("clear");
    UPROPERTY() FString GraphicsPreset = TEXT("high");
    UPROPERTY() float Fov = 70.f;
    UPROPERTY() float Volume = 0.7f;
    UPROPERTY() FString CameraMode = TEXT("chase");

    UFUNCTION(BlueprintCallable, Category = "Save") static URKSaveGame* LoadOrCreate();
    UFUNCTION(BlueprintCallable, Category = "Save") bool SaveToSlot(const FString& SlotName = TEXT("RoadKingSave"));
};
