import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkerForm } from './worker-form';

describe('WorkerForm', () => {
  let component: WorkerForm;
  let fixture: ComponentFixture<WorkerForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkerForm],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkerForm);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
