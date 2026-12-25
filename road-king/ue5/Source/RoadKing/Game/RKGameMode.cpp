#include "RKGameMode.h"
#include "RKSaveGame.h"
#include "Vehicles/RKTruckPawn.h"
#include "RoadKing.h"

ARKGameMode::ARKGameMode()
{
    DefaultPawnClass = ARKTruckPawn::StaticClass();
}

void ARKGameMode::BeginPlay()
{
    Super::BeginPlay();
    Save = URKSaveGame::LoadOrCreate();
}

void ARKGameMode::StartCareer()
{
    Mode = ERKGameMode::Career;
    JobMarket = GenerateJobMarket(TEXT("veltora"), 8);
}

void ARKGameMode::StartMode(ERKGameMode NewMode)
{
    Mode = NewMode;
    if (NewMode == ERKGameMode::QuickDelivery || NewMode == ERKGameMode::TimeChallenge || NewMode == ERKGameMode::HeavyCargo)
    {
        TArray<FRKJob> Offers = GenerateJobMarket(TEXT("veltora"), 1);
        if (Offers.Num() > 0)
        {
            FRKJob Job = Offers[0];
            Job.bSpecial = (NewMode == ERKGameMode::HeavyCargo);
            if (NewMode == ERKGameMode::TimeChallenge) Job.DeadlineHours *= 0.55f;
            JobMarket.Insert(Job, 0);
            AcceptJob(Job.Id);
        }
    }
}

float ARKGameMode::JobDistanceKm(FName A, FName B) const
{
    // In the full project this queries the road spline network; placeholder straight-line factor.
    return 120.f;
}

TArray<FRKJob> ARKGameMode::GenerateJobMarket(FName FromCity, int32 Count)
{
    static const TArray<FName> CargoIds = {TEXT("food"), TEXT("construction"), TEXT("vehicles"), TEXT("industrial"), TEXT("timber"), TEXT("agri"), TEXT("fragile"), TEXT("refrigerated"), TEXT("oversize"), TEXT("liquid")};
    static const TArray<FName> Cities = {TEXT("veltora"), TEXT("nordhaven"), TEXT("corvane"), TEXT("aldenbrook"), TEXT("steinbach"), TEXT("marlow"), TEXT("fennwick")};
    TArray<FRKJob> Out;
    for (int32 i = 0; i < Count; i++)
    {
        FRKJob J;
        J.Id = FString::Printf(TEXT("J%d"), FMath::RandRange(1000, 999999));
        J.FromCity = FromCity;
        do { J.ToCity = Cities[FMath::RandRange(0, Cities.Num() - 1)]; } while (J.ToCity == FromCity);
        J.Stops = {J.ToCity};
        J.CargoId = CargoIds[FMath::RandRange(0, CargoIds.Num() - 1)];
        J.CargoName = J.CargoId.ToString();
        J.WeightKg = FMath::RoundToFloat(FMath::FRandRange(8000.f, 30000.f) / 100.f) * 100.f;
        J.DistanceKm = JobDistanceKm(J.FromCity, J.ToCity);
        J.DeadlineHours = FMath::Max(2.f, J.DistanceKm / 68.f * 1.3f);
        J.HoursLeft = J.DeadlineHours;
        J.Pay = FMath::RoundToFloat(J.DistanceKm * 3.2f * (J.WeightKg / 1000.f) * 0.62f);
        Out.Add(J);
    }
    return Out;
}

bool ARKGameMode::AcceptJob(const FString& JobId)
{
    if (!Save || Save->bHasActiveJob) return false;
    for (const FRKJob& J : JobMarket)
    {
        if (J.Id == JobId)
        {
            Save->ActiveJob = J;
            Save->ActiveJob.Status = ERKJobStatus::Active;
            Save->bHasActiveJob = true;
            return true;
        }
    }
    return false;
}

void ARKGameMode::CompleteActiveJob()
{
    if (!Save || !Save->bHasActiveJob) return;
    const FRKJob& J = Save->ActiveJob;
    float Pay = J.Pay;
    if (J.HoursLeft < 0.f) Pay -= J.Pay * 0.35f;
    Pay -= J.Pay * 0.45f * (J.CargoDamagePct / 100.f);
    Save->Money += FMath::Max(0.f, Pay);
    Save->TotalRevenue += FMath::Max(0.f, Pay);
    Save->CompletedJobs++;
    Save->TotalKm += J.DistanceKm;
    Save->Xp += 120.f + J.DistanceKm * 2.2f;
    Save->bHasActiveJob = false;
    SaveGame();
}

void ARKGameMode::SaveGame()
{
    if (Save) Save->SaveToSlot();
}
