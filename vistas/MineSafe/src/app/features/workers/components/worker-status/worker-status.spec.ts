import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkerStatus } from './worker-status';

describe('WorkerStatus', () => {
  let component: WorkerStatus;
  let fixture: ComponentFixture<WorkerStatus>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkerStatus],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkerStatus);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
