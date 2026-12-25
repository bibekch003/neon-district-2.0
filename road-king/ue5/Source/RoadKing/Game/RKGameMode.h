#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "RKJobTypes.h"
#include "RKGameMode.generated.h"

class ARKTruckPawn;
class URKSaveGame;

UENUM(BlueprintType)
enum class ERKGameMode : uint8 { Career, FreeRoam, QuickDelivery, TimeChallenge, HeavyCargo, ParkingChallenge, Convoy, DrivingSchool };

UCLASS()
class ROADKING_API ARKGameMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    ARKGameMode();
    virtual void BeginPlay() override;

    UPROPERTY(BlueprintReadOnly) TObjectPtr<URKSaveGame> Save;
    UPROPERTY(BlueprintReadOnly) ERKGameMode Mode = ERKGameMode::Career;
    UPROPERTY(BlueprintReadOnly) TArray<FRKJob> JobMarket;

    UFUNCTION(BlueprintCallable) void StartCareer();
    UFUNCTION(BlueprintCallable) void StartMode(ERKGameMode NewMode);
    UFUNCTION(BlueprintCallable) TArray<FRKJob> GenerateJobMarket(FName FromCity, int32 Count = 8);
    UFUNCTION(BlueprintCallable) bool AcceptJob(const FString& JobId);
    UFUNCTION(BlueprintCallable) void CompleteActiveJob();
    UFUNCTION(BlueprintCallable) void SaveGame();

private:
    float JobDistanceKm(FName A, FName B) const;
};
